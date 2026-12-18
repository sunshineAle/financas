// Backup do Sistema Financeiro: arquivo .sfin (JSON do estado inteiro, compactado e cifrado com a senha de acesso).
// Formato e rotas: /home/claude/work-cartoes/CONTRATO-SFIN.md.
//   import { configBackup, gerarArquivo, baixar, salvarNaPasta, compartilhar, lerArquivo, restaurar, verificarLembrete } from './backup.js';
import { reactive, ref, toRaw } from 'vue';
import { kvGet, kvSet, kvDel } from './idb.js';
import { apelidoSalvo, senhaDaSessao, modoPWA, chaveMestraDaSessao, embrulhoSenha, embrulhoRecuperacao, desembrulharMestra, normalizarCodigo, codigoValido, adotarMestra } from './acesso.js';
import { testarRecuperacaoIsolada } from './validacaoBackup.js';
import { perfil } from './perfil.js';
import { lerOrdem, salvarOrdem, CHAVES_ORDEM } from './ordem.js';
import { avisar } from './avisos.js';
import { PROVEDORES, estadoNuvem, nuvemConectada, enviarParaNuvem, listarNuvem, baixarDaNuvem } from './nuvem/index.js';
import { registrarRestaurado } from './nuvem/conhecidos.js';

const CFG = 'sf:backup:cfg';
const ITER = 250000;
export const INTERVALOS = [
  { id: 'desligado', rotulo: 'Sem lembrete', dias: 0 },
  { id: 'diario', rotulo: 'Todo dia', dias: 1 },
  { id: 'semanal', rotulo: 'Toda semana', dias: 7 },
  { id: 'quinzenal', rotulo: 'A cada 15 dias', dias: 15 },
  { id: 'mensal', rotulo: 'Todo mês', dias: 30 },
];

// ---- Configuração (localStorage: é preferência do aparelho) --------------------------------
function lerCfg() {
  const base = { intervalo: 'semanal', criptografar: true, automatico: true, manter: 4, ultimo: null, ultimoDestino: null, instalado_em: new Date().toISOString() };
  try { return { ...base, ...(JSON.parse(localStorage.getItem(CFG) || 'null') || {}) }; } catch { return base; }
}
export const configBackup = reactive(lerCfg());
export function salvarConfig() { try { localStorage.setItem(CFG, JSON.stringify({ ...configBackup })); } catch { /* ignora */ } }
salvarConfig();

export const estadoPasta = reactive({ nome: null, permissao: null }); // permissao: 'granted' | 'prompt' | 'denied' | null
export const suporte = {
  pasta: typeof window !== 'undefined' && 'showDirectoryPicker' in window,
  // Web Share com ARQUIVO (celular: "Salvar em" Drive, OneDrive, Dropbox, Proton, Mega, iCloud). Testa de verdade com um arquivo-amostra.
  compartilhar: () => { try { return typeof navigator !== 'undefined' && !!navigator.canShare && !!navigator.share && navigator.canShare({ files: [new File(['x'], 'a.sfin', { type: 'application/octet-stream' })] }); } catch { return false; } },
  cripto: typeof crypto !== 'undefined' && !!crypto.subtle,
  gzip: typeof CompressionStream !== 'undefined',
};
export const ocupado = ref(false);

// ---- base64 / gzip / AES-GCM -------------------------------------------------------------
const b64 = (bytes) => { const u = new Uint8Array(bytes); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const deB64 = (t) => { const bin = atob(t); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
async function fluxo(bytes, Transform, formato) {
  const t = new Transform(formato);
  const w = t.writable.getWriter();
  w.write(bytes); w.close();
  return new Uint8Array(await new Response(t.readable).arrayBuffer());
}
const gzip = (b) => fluxo(b, CompressionStream, 'gzip');
const gunzip = (b) => fluxo(b, DecompressionStream, 'gzip');
async function chaveDe(senha, sal, iter) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// ---- Exportar / importar (rotas do backend; fallback: banco SQLite bruto no PWA) ------------
export async function exportarDados() {
  let r = null;
  try { r = await fetch('/api/backup/exportar', { credentials: 'include' }); } catch { r = null; }
  if (r && r.ok) return await r.json();
  if (modoPWA && globalThis.__BANCO_DEMO && globalThis.__BANCO_DEMO.exportarBytes) {
    return { formato: 'sqlite-bruto', versao_esquema: 0, exportado_em: new Date().toISOString(), base64: b64(globalThis.__BANCO_DEMO.exportarBytes()) };
  }
  throw new Error('Não foi possível ler os dados para o backup.');
}

export function contarDados(dados) {
  if (!dados) return {};
  if (dados.formato === 'sqlite-bruto') return { 'banco completo': Math.round((dados.base64.length * 3) / 4 / 1024) + ' KB' };
  const out = {};
  for (const [t, linhas] of Object.entries(dados.tabelas || {})) {
    if (t === 'diario_alteracoes') continue;
    out[t] = (linhas || []).filter((l) => !l.excluido_em).length;
  }
  return out;
}

const dois = (n) => String(n).padStart(2, '0');
export function nomeDoArquivo(d = new Date()) {
  return `${import.meta.env.VITE_PREVIA ? 'previa-' : ''}sistema-financeiro-${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}-${dois(d.getHours())}${dois(d.getMinutes())}.sfin`;
}

export async function empacotar(dados, { criptografar = configBackup.criptografar, senha = senhaDaSessao() } = {}) {
  const env = { sfin: 1, criado_em: new Date().toISOString(), versao_esquema: dados.versao_esquema ?? null, aparelho: (dados.aparelho && dados.aparelho.id) || null, tipo: dados.formato === 'sqlite-bruto' ? 'sqlite-bruto' : 'dados', compressao: null, criptografia: null, dados: null };
  let bytes = new TextEncoder().encode(JSON.stringify(dados));
  if (suporte.gzip) { bytes = await gzip(bytes); env.compressao = 'gzip'; }
  const mestra = chaveMestraDaSessao();
  if (criptografar && mestra && embrulhoSenha()) {
    // v2: conteúdo cifrado pela chave mestra; a chave vai embrulhada pela senha atual e pelo código de recuperação.
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const k = await crypto.subtle.importKey('raw', mestra, 'AES-GCM', false, ['encrypt']);
    bytes = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, bytes));
    env.criptografia = { alg: 'AES-GCM-256', chave: 'mestra', iv: b64(iv), chaves: { senha: embrulhoSenha(), recuperacao: embrulhoRecuperacao() } };
  } else if (criptografar) {
    if (!senha) throw new Error('Desbloqueie o app com a senha de acesso para cifrar o backup.');
    if (!suporte.cripto) throw new Error('Este navegador não oferece criptografia. Desligue a criptografia ou use o app instalado (HTTPS).');
    const sal = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const chave = await chaveDe(senha, sal, ITER);
    bytes = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chave, bytes));
    env.criptografia = { alg: 'AES-GCM-256', kdf: 'PBKDF2-SHA256', iteracoes: ITER, sal: b64(sal), iv: b64(iv) };
  }
  env.dados = b64(bytes);
  return JSON.stringify(env);
}

export function lerEnvelope(texto) {
  let env;
  try { env = JSON.parse(texto); } catch { throw new Error('Este arquivo não é um backup .sfin válido.'); }
  if (!env || env.sfin !== 1 || env.dados == null) throw new Error('Este arquivo não é um backup .sfin válido.');
  return env;
}
export const estaCifrado = (env) => !!env.criptografia;

let ultimaMestra = null;
// Cada prévia retém apenas a chave correspondente ao seu conteúdo, fora do estado reativo/serializável.
const mestrasDasPrevias = new WeakMap();
// Chave mestra do último backup aberto (v2). A tela de acesso a guarda, cifrada por uma chave NÃO-EXTRAÍVEL no IndexedDB,
// para o aparelho adotá-la ao criar a senha nova depois de restaurar (o mesmo código de recuperação continua valendo).
export async function guardarMestraParaAdotar(dados) {
  const chaveAberta = dados ? mestrasDasPrevias.get(toRaw(dados)) : ultimaMestra;
  if (!chaveAberta) { await kvDel('sf:mestra-tmp'); return; }
  const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, chaveAberta.mestra));
  // rec pode vir de um objeto reativo da tela (Proxy): copia em JSON puro para o IndexedDB aceitar.
  const rec = chaveAberta.rec ? JSON.parse(JSON.stringify(chaveAberta.rec)) : null;
  if (!(await kvSet('sf:mestra-tmp', { k, iv, ct, rec }))) throw new Error('Não foi possível guardar a chave do backup.');
}
export async function adotarMestraGuardada() {
  const t = await kvGet('sf:mestra-tmp');
  if (!t) return false;
  try { adotarMestra(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: t.iv }, t.k, t.ct)), t.rec); } catch { return false; }
  return true;
}
export const descartarMestraGuardada = () => kvDel('sf:mestra-tmp');
export async function abrirEnvelope(env, senha, capturarMestra) {
  let mestraAberta = null;
  if (!capturarMestra) ultimaMestra = null;
  let bytes;
  if (typeof env.dados !== 'string') return env.dados;
  bytes = deB64(env.dados);
  if (env.criptografia && env.criptografia.chave === 'mestra') {
    if (!senha) throw new Error('Informe a senha do backup ou o código de recuperação.');
    const c = env.criptografia;
    let mestra = await desembrulharMestra(c.chaves && c.chaves.senha, senha);
    if (!mestra && codigoValido(senha)) mestra = await desembrulharMestra(c.chaves && c.chaves.recuperacao, normalizarCodigo(senha));
    if (!mestra) throw new Error('Senha ou código de recuperação incorreto para este backup.');
    try {
      const k = await crypto.subtle.importKey('raw', mestra, 'AES-GCM', false, ['decrypt']);
      bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(c.iv) }, k, bytes));
    } catch { throw new Error('O conteúdo do backup está corrompido.'); }
    // Guarda para o aparelho adotar a mesma chave (o código de recuperação continua valendo depois de restaurar).
    mestraAberta = { mestra, rec: (c.chaves && c.chaves.recuperacao) || null };
  } else if (env.criptografia) {
    if (!senha) throw new Error('Informe a senha usada neste backup.');
    try {
      const c = env.criptografia;
      const chave = await chaveDe(senha, deB64(c.sal), c.iteracoes || ITER);
      bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(c.iv) }, chave, bytes));
    } catch { throw new Error('Senha incorreta para este backup (use a senha de acesso da época em que ele foi feito).'); }
  }
  if (env.compressao === 'gzip') bytes = await gunzip(bytes);
  let dados;
  try { dados = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Error('O conteúdo do backup está corrompido.'); }
  if (capturarMestra) capturarMestra(mestraAberta); else ultimaMestra = mestraAberta;
  return dados;
}

// ---- Preferências do aparelho que viajam no backup ----------------------------------------
// Perfil (nome, foto, figurinha, cor do avatar) e a ordem das listas (Contas e Cartões) ficam no localStorage, fora do
// banco; por isso vão num bloco próprio do backup e voltam ao restaurar (antes, a ordem e a cor se perdiam).
function preferenciasDoAparelho(dados) {
  const ordem = {};
  CHAVES_ORDEM.forEach((k) => { const l = lerOrdem(k); if (l.length) ordem[k] = l; });
  return { perfil: { ...toRaw(perfil), nome: perfil.nome || apelidoSalvo() || dados?.usuario?.nome || '' }, ordem };
}
// Substituir: o backup manda. Mesclar: só preenche o que este aparelho ainda não tem.
export function aplicarPreferencias(dados, modo = 'substituir') {
  if (!dados || typeof dados !== 'object') return;
  const p = dados.perfil && typeof dados.perfil === 'object' ? dados.perfil : null;
  if (p) {
    ['nome', 'email', 'foto', 'cor', 'figurinha'].forEach((c) => {
      if (typeof p[c] !== 'string') return;
      if (modo === 'substituir' || !perfil[c] || (c === 'cor' && perfil.cor === 'azul')) perfil[c] = p[c];
    });
    try { localStorage.setItem('sf:perfil', JSON.stringify({ ...toRaw(perfil) })); } catch { /* sem armazenamento */ }
  }
  const o = dados.ordem && typeof dados.ordem === 'object' ? dados.ordem : null;
  if (o) {
    CHAVES_ORDEM.forEach((k) => {
      if (!Array.isArray(o[k])) return;
      if (modo === 'substituir' || !lerOrdem(k).length) salvarOrdem(k, o[k]);
    });
  }
}

// ---- Gerar e entregar ---------------------------------------------------------------------
export async function gerarArquivo(opcoes) {
  const dados = await exportarDados();
  // O nome e as preferências de exibição viajam DENTRO do conteúdo cifrado, nunca no cabeçalho.
  Object.assign(dados, preferenciasDoAparelho(dados));
  const texto = await empacotar(dados, opcoes);
  return { nome: nomeDoArquivo(), blob: new Blob([texto], { type: 'application/octet-stream' }), tamanho: texto.length };
}

function marcarFeito(destino) {
  configBackup.ultimo = new Date().toISOString();
  configBackup.ultimoDestino = destino;
  salvarConfig();
}

export async function baixar() {
  const { nome, blob } = await gerarArquivo();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  marcarFeito('arquivo');
  return nome;
}

export async function compartilhar() {
  const { nome, blob } = await gerarArquivo();
  const arquivo = new File([blob], nome, { type: 'application/octet-stream' });
  if (!navigator.canShare || !navigator.canShare({ files: [arquivo] })) throw new Error('Este aparelho não compartilha arquivos. Use "Baixar arquivo".');
  await navigator.share({ files: [arquivo], title: 'Backup Dagda Capital' });
  marcarFeito('compartilhado');
  return nome;
}

// ---- Pasta da nuvem (File System Access API) -----------------------------------------------
let handlePasta = null;
export async function carregarPasta() {
  try { handlePasta = await kvGet('pasta-backup'); } catch { handlePasta = null; }
  estadoPasta.nome = handlePasta ? handlePasta.name : null;
  estadoPasta.permissao = null;
  if (handlePasta && handlePasta.queryPermission) {
    try { estadoPasta.permissao = await handlePasta.queryPermission({ mode: 'readwrite' }); } catch { /* ignora */ }
  }
  return estadoPasta;
}
export async function escolherPasta() {
  if (!suporte.pasta) throw new Error('Este navegador não deixa escolher uma pasta. Use "Baixar arquivo" ou "Compartilhar".');
  const h = await window.showDirectoryPicker({ id: 'sf-backup', mode: 'readwrite' });
  handlePasta = h;
  await kvSet('pasta-backup', h);
  estadoPasta.nome = h.name; estadoPasta.permissao = 'granted';
  return h.name;
}
export async function esquecerPasta() { handlePasta = null; await kvDel('pasta-backup'); estadoPasta.nome = null; estadoPasta.permissao = null; }

async function garantirPermissao(pedir) {
  if (!handlePasta) throw new Error('Escolha uma pasta primeiro.');
  let p = await handlePasta.queryPermission({ mode: 'readwrite' });
  if (p !== 'granted' && pedir) p = await handlePasta.requestPermission({ mode: 'readwrite' });
  estadoPasta.permissao = p;
  return p === 'granted';
}

export async function salvarNaPasta({ pedirPermissao = true } = {}) {
  if (!handlePasta) await carregarPasta();
  if (!(await garantirPermissao(pedirPermissao))) throw new Error('Sem permissão para gravar na pasta. Toque em "Salvar na pasta" para liberar.');
  const { nome, blob } = await gerarArquivo();
  const fh = await handlePasta.getFileHandle(nome, { create: true });
  const w = await fh.createWritable();
  await w.write(blob); await w.close();
  try { // mantém só os N mais recentes
    const nomes = [];
    for await (const [n, h] of handlePasta.entries()) if (h.kind === 'file' && /^sistema-financeiro-.*\.sfin$/.test(n)) nomes.push(n);
    nomes.sort().reverse();
    for (const velho of nomes.slice(Math.max(1, Number(configBackup.manter) || 10))) await handlePasta.removeEntry(velho);
  } catch { /* limpeza é opcional */ }
  marcarFeito('pasta');
  return nome;
}

export async function listarDaPasta() {
  if (!handlePasta) await carregarPasta();
  if (!(await garantirPermissao(true))) throw new Error('Sem permissão para ler a pasta.');
  const itens = [];
  for await (const [n, h] of handlePasta.entries()) {
    if (h.kind === 'file' && n.endsWith('.sfin')) { const f = await h.getFile(); itens.push({ nome: n, tamanho: f.size, data: f.lastModified, file: f }); }
  }
  return itens.sort((a, b) => b.nome.localeCompare(a.nome));
}

// ---- Nuvem (Google Drive / OneDrive via OAuth no navegador; ver services/nuvem/) -----------------
// Envia o .sfin JÁ cifrado (o texto nunca sai em claro); mantém só os `manter` mais recentes na pasta do app.
export async function enviarNuvem(id) {
  if (!configBackup.criptografar) throw new Error('Ative a criptografia em Dados e backup antes de enviar cópias à nuvem.');
  const { nome, blob } = await gerarArquivo();
  await enviarParaNuvem(id, nome, await blob.text(), { manter: configBackup.manter });
  marcarFeito(id);
  return nome;
}
export const listarBackupsNuvem = (id, opcoes) => listarNuvem(id, opcoes);
// Baixa o item escolhido e entrega no mesmo formato de lerArquivo (env, cifrado...), para seguir o fluxo de prévia/restauração.
// A cópia da nuvem aberta por último: se for restaurada, fica registrada como conhecida (ver nuvem/conhecidos.js).
let pendenteNuvem = null;
export async function abrirBackupNuvem(id, item) {
  const texto = await baixarDaNuvem(id, item);
  const lido = await lerArquivo(new File([texto], item.nome, { type: 'application/octet-stream' }));
  pendenteNuvem = item;
  return lido;
}
export { PROVEDORES, estadoNuvem, nuvemConectada };

// ---- Restaurar ------------------------------------------------------------------------------
export async function lerArquivo(file) {
  pendenteNuvem = null;
  const texto = await file.text();
  const env = lerEnvelope(texto);
  return { env, cifrado: estaCifrado(env), nome: file.name, tamanho: file.size };
}
export async function previa(env, senha) {
  let mestraDaPrevia = null;
  const dados = await abrirEnvelope(env, senha, chave => { mestraDaPrevia = chave; });
  const verificacao = await testarRecuperacaoIsolada(dados);
  if (mestraDaPrevia) mestrasDasPrevias.set(dados, mestraDaPrevia);
  return { dados, contagens: contarDados(dados), criado_em: env.criado_em, aparelho: env.aparelho, verificacao };
}

export async function guardarCopiaDeSeguranca() {
  const dados = await exportarDados();
  Object.assign(dados, preferenciasDoAparelho(dados));
  const ok = await kvSet('copia-seguranca', { em: new Date().toISOString(), dados });
  return ok;
}
export async function temCopiaDeSeguranca() { const c = await kvGet('copia-seguranca'); return c ? c.em : null; }

async function aplicar(dados, modo) {
  if (dados.formato === 'sqlite-bruto') {
    if (modo === 'mesclar') throw new Error('Este backup é do tipo "banco completo" e só permite Substituir.');
    const h = globalThis.__PERSISTENCIA_BANCO;
    if (!h || !h.gravarAgora) throw new Error('Não foi possível gravar o banco neste ambiente.');
    await h.gravarAgora(deB64(dados.base64));
    return { ok: true, recarregar: true };
  }
  const r = await fetch('/api/backup/importar', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ modo, dados }) });
  let corpo = {};
  try { corpo = await r.json(); } catch { /* sem corpo */ }
  if (!r.ok) throw new Error(corpo.erro || 'Não foi possível restaurar o backup.');
  return { ...corpo, recarregar: true };
}

// Restaura. Antes de SUBSTITUIR, guarda uma cópia de segurança do estado atual (desfazível).
export async function restaurar(dados, modo = 'substituir') {
  ocupado.value = true;
  try {
    if (modo === 'substituir') await guardarCopiaDeSeguranca().catch(() => {});
    const r = await aplicar(dados, modo);
    aplicarPreferencias(dados, modo);
    if (pendenteNuvem) { registrarRestaurado(pendenteNuvem); pendenteNuvem = null; }
    return r;
  } finally { ocupado.value = false; }
}
export async function desfazerRestauracao() {
  const c = await kvGet('copia-seguranca');
  if (!c) throw new Error('Não há cópia de segurança guardada.');
  const r = await aplicar(c.dados, 'substituir');
  aplicarPreferencias(c.dados, 'substituir');
  return r;
}

// ---- Lembrete -------------------------------------------------------------------------------
export function diasDesdeUltimo() {
  const ref0 = configBackup.ultimo || configBackup.instalado_em;
  return (Date.now() - new Date(ref0).getTime()) / 86400000;
}
export function backupDevido() {
  const it = INTERVALOS.find((i) => i.id === configBackup.intervalo);
  if (!it || !it.dias) return false;
  return diasDesdeUltimo() >= it.dias;
}
export function textoUltimoBackup() {
  if (!configBackup.ultimo) return 'Nenhum backup feito ainda';
  const d = new Date(configBackup.ultimo);
  return `Último backup: ${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

let rodando = false;
let cicloLembreteExibido = null;
export async function verificarLembrete() {
  const ciclo = `${configBackup.ultimo || configBackup.instalado_em}|${configBackup.intervalo}`;
  if (rodando || cicloLembreteExibido === ciclo || !backupDevido()) return;
  rodando = true;
  try {
    const { abrirBackupRapido } = await import('./backupRapido.js');
    cicloLembreteExibido = ciclo;
    if (document.querySelector('[role="dialog"]')) {
      avisar('Hora do backup. Confirme quando puder.', { grupo: 'lembrete-backup', tipo: 'alerta', duracao: 30000,
        aoTocar: abrirBackupRapido, acoes: [{ rotulo: 'Fazer backup', primaria: true, acao: abrirBackupRapido }] });
    } else abrirBackupRapido();
  } finally { rodando = false; }
}

let ligado = false;
export function iniciarLembrete() {
  if (ligado) return;
  ligado = true;
  carregarPasta().catch(() => {});
  setTimeout(verificarLembrete, 2500);
  // Backup mais recente de outro aparelho no Google Drive (anotação 116): confere ao abrir e ao voltar ao app.
  const conferirNuvem = () => import('./backupMaisNovo.js').then((m) => m.conferirAoAbrir()).catch(() => {});
  setTimeout(conferirNuvem, 4000);
  setInterval(verificarLembrete, 30 * 60 * 1000);
  let ultimaVez = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - ultimaVez > 600000) { ultimaVez = Date.now(); verificarLembrete(); conferirNuvem(); }
  });
}

// Recarrega o app depois de restaurar, garantindo que o banco local já foi gravado.
export async function recarregarApp() {
  try { const h = globalThis.__PERSISTENCIA_BANCO; if (h && h.flush) await h.flush(); } catch { /* ignora */ }
  location.reload();
}

// Usada somente para conferir cópias com a chave da sessão já desbloqueada.
export async function validarBackupDaSessao(texto) {
  const env = lerEnvelope(texto);
  let dados;
  const mestra = chaveMestraDaSessao();
  if (env.criptografia?.chave === 'mestra' && mestra) {
    try {
      const chave = await crypto.subtle.importKey('raw', mestra, 'AES-GCM', false, ['decrypt']);
      let bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(env.criptografia.iv) }, chave, deB64(env.dados)));
      if (env.compressao === 'gzip') bytes = await gunzip(bytes);
      dados = JSON.parse(new TextDecoder().decode(bytes));
    } catch { throw new Error('Esta cópia não pôde ser aberta com o acesso atual. Nenhuma cópia foi descartada.'); }
  } else dados = await abrirEnvelope(env, senhaDaSessao());
  return testarRecuperacaoIsolada(dados);
}
export async function excluirBackupNuvem(id, item) {
  if (id !== 'google') throw new Error('A exclusão protegida está disponível apenas para as cópias ocultas do Google Drive.');
  const { excluirCopiaSegura } = await import('./protecaoBackups.js');
  return excluirCopiaSegura(PROVEDORES[id], item);
}
