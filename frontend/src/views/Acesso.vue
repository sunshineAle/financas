<script setup>
import AssinaturaAlt from '../components/AssinaturaAlt.vue';
// Tela de acesso do PWA (antes do app): criar a senha de acesso na 1ª vez, pedir ao abrir,
// e "Esqueci a senha" -> restaurar um backup (e criar uma senha nova). Tudo no aparelho, sem servidor.
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { fecharNoFundo } from '../utils/fecharNoFundo.js';
import Orbe from '../components/Orbe.vue';
import MarcaDagda from '../components/MarcaDagda.vue';
import { DatabaseBackup, Smartphone, Cloud, ChevronDown, ChevronRight, X, ShieldCheck, WifiOff, LockKeyhole, Download, Fingerprint, Delete, KeyRound, CirclePlus, Clock3, FileDown } from 'lucide-vue-next';
import { configurada, criarSenha, verificarSenha, validarNovaSenha, validarApelido, apelidoSalvo, esperaAteTentar, biometriaMarcada, biometriaSuportada, desbloquearComBiometria, ativarBiometria,
  adotarMestra, codigoValido, acessoEhPin, gerarNovoCodigo, confirmarCodigoGuardado, entrarComCodigo, redefinirSenhaComCodigo, aplicarRecAdotado, codigoRecuperacaoPendente, apagarTudo } from '../services/acesso.js';
import ChaveRecuperacao from '../components/ChaveRecuperacao.vue';
import { jaInstalado, instalarApp, ehApple } from '../services/instalacao.js';
import InstrucoesInstalacao from '../components/InstrucoesInstalacao.vue';
import { perfil } from '../services/perfil.js';
import { lerArquivo, previa, restaurar, recarregarApp, configBackup, salvarConfig, PROVEDORES, listarBackupsNuvem, abrirBackupNuvem, enviarNuvem, guardarMestraParaAdotar, adotarMestraGuardada, descartarMestraGuardada } from '../services/backup.js';
import { conectarNuvem } from '../services/nuvem/index.js';
import AjudaSecao from '../components/AjudaSecao.vue';
import ListaBackups from '../components/ListaBackups.vue';
import RestaurarBackupModal from '../components/RestaurarBackupModal.vue';
import OrigemBackup from '../components/OrigemBackup.vue';
import ComecarDoZeroModal from '../components/ComecarDoZeroModal.vue';
import { reavisar } from '../services/atualizacao.js';
import { marcarPrimeiroCadastro } from '../services/primeiroCadastro.js';

const emit = defineEmits(['liberado']);
const ehPrevia = !!import.meta.env.VITE_PREVIA;
// Prepara a biblioteca antes do clique: o Google exige gesto direto do usuário para abrir a janela.
onMounted(() => { if (PROVEDORES.google.configurado()) PROVEDORES.google.preparar().catch(() => {}); });

const partesOrbe = [
  { nome: 'Entradas', valor: 1, cor: 'var(--entrada-royal-medio)' },
  { nome: 'Metas', valor: 1, cor: 'var(--meta-violeta-medio)' },
  { nome: 'Saídas', valor: 1, cor: 'var(--saida-carmim-medio)' },
  { nome: 'Alerta', valor: 1, cor: 'var(--saida-ambar-medio)' },
  { nome: 'Investimentos', valor: 1, cor: 'var(--investimento-esmeralda-medio)' },
];

// modo: entrar | criar | redefinir (após restaurar) | restaurar | codigo (esqueci: digitar o código) | nova-senha (após o código) | chave (mostrar o código novo)
const posRestauro = (() => { try { return sessionStorage.getItem('sf:pos-restauro') === '1'; } catch { return false; } })();
const modo = ref(posRestauro ? 'redefinir' : (configurada() ? 'entrar' : 'escolher'));
const apelido = ref(apelidoSalvo() || perfil.nome || '');
const senha = ref('');
const confirmacao = ref('');
const erro = ref('');
const carregando = ref(false);
const espera = ref(0);
let relogio = null;

function iniciarEspera() {
  espera.value = esperaAteTentar();
  clearInterval(relogio);
  if (espera.value > 0) relogio = setInterval(() => { espera.value = esperaAteTentar(); if (espera.value <= 0) clearInterval(relogio); }, 1000);
}
onMounted(iniciarEspera);
// Nova versão ignorada antes: o convite volta sempre que a tela de entrada aparece.
onMounted(reavisar);

// Boas-vindas: só no primeiro acesso (cadastro novo). Quem já tem acesso vê só o desbloqueio.
const boasVindas = computed(() => ['criar', 'escolher'].includes(modo.value));
const BENEFICIOS = [
  { icone: ShieldCheck, texto: 'Seus dados ficam só no seu aparelho' },
  { icone: WifiOff, texto: 'Funciona offline, sem servidor' },
  { icone: LockKeyhole, texto: 'Backup criptografado, só você abre' },
];
const mostrarInstrucoes = ref(false);
async function instalar() {
  const r = await instalarApp({ previa: ehPrevia });
  mostrarInstrucoes.value = r === 'instrucoes';
}

// Desbloqueio por biometria (se foi ativado no Perfil e o aparelho ainda oferece).
// Anotação 111: a entrada não pede nada ao abrir. A biometria (ou o PIN/senha) só é pedida ao tocar em
// "Acessar" ou num atalho, numa folha "Confirme que é você". Sem biometria, a folha já abre no PIN/senha.
const bioDisponivel = ref(false);
const ehPinAcesso = acessoEhPin();
onMounted(async () => { bioDisponivel.value = biometriaMarcada() && await biometriaSuportada(); });
// Cada pedido de biometria tem um número; Cancelar/Esc invalidam o pedido em curso, e uma digital confirmada
// depois disso não abre o app (QA, 03/12).
let tentativaBio = 0;
async function entrarComBiometria() {
  const minha = ++tentativaBio;
  erro.value = ''; carregando.value = true;
  try {
    await desbloquearComBiometria();
    if (minha === tentativaBio && (folhaAcesso.value || modo.value !== 'entrar')) liberar();
  } catch (e) {
    if (minha === tentativaBio) erro.value = e.message;
    bioDisponivel.value = biometriaMarcada(); // o serviço pode ter desativado a biometria: não oferecer de novo à toa
  } finally { if (minha === tentativaBio) carregando.value = false; }
}

// ---- Entrada habitual (anotação 111): esfera com saudação, atalhos e faixa "Acessar" ----
const nomeEntrada = (apelidoSalvo() || perfil.nome || '').trim();
const saudacao = (() => { const h = new Date().getHours(); return h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite'; })();
// Cada atalho só guarda a intenção; a ação abre depois do desbloqueio (rota lida em demo/pwa/entry.js).
const ATALHOS = [
  { id: 'lancar', rotulo: 'Lançar', icone: CirclePlus, rota: '/transacoes?novo=saida' },
  { id: 'saldo', rotulo: 'Disponível agora', icone: Clock3, rota: '/' },
  { id: 'importar', rotulo: 'Importar extrato', icone: FileDown, rota: '/importar' },
  { id: 'guardar', rotulo: 'Guardar', icone: Download, rota: '/objetivos' },
];
const AJUDA_ENTRADA = [...BENEFICIOS.map((b) => b.texto + '.'), 'Os atalhos pedem sua biometria, PIN ou senha antes de abrir qualquer dado.'];
const folhaAcesso = ref(false);
const etapaAcesso = ref('bio'); // bio | codigo
const intencao = ref('');
let origemFoco = null;
// Foco entra na folha (primeiro controle útil) e volta ao botão que a abriu.
function focarFolha() {
  nextTick(() => {
    const f = document.querySelector('[data-confirmar]');
    if (!f) return;
    const alvo = f.querySelector('input, [data-usar-codigo]') || f.querySelector('button:not([disabled])');
    if (alvo) alvo.focus();
  });
}
function fecharFolha() {
  folhaAcesso.value = false; tentativaBio++; carregando.value = false; senha.value = '';
  const o = origemFoco; origemFoco = null;
  if (o && document.contains(o)) nextTick(() => o.focus());
}
function abrirAcesso(id = '') {
  origemFoco = document.activeElement;
  intencao.value = id; erro.value = ''; senha.value = '';
  folhaAcesso.value = true;
  if (bioDisponivel.value) { etapaAcesso.value = 'bio'; entrarComBiometria(); } // mesmo toque: o navegador exige gesto do usuário
  else etapaAcesso.value = 'codigo';
  focarFolha();
}
function usarCodigo() { tentativaBio++; carregando.value = false; erro.value = ''; senha.value = ''; etapaAcesso.value = 'codigo'; focarFolha(); }
function cancelarAcesso() { intencao.value = ''; erro.value = ''; fecharFolha(); }
const fundoAcesso = fecharNoFundo(() => cancelarAcesso());
const fundoFolha = fecharNoFundo(() => { folha.value = false; });
function sairDaFolha(acao) { intencao.value = ''; origemFoco = null; fecharFolha(); acao(); }
// Saiu do modo "entrar" com a folha aberta (ex.: código de recuperação pendente após o PIN): fecha a folha sem
// perder o atalho escolhido; ele abre depois de "Entrar no app".
watch(modo, (m) => { if (m !== 'entrar' && folhaAcesso.value) { origemFoco = null; fecharFolha(); } });
function teclaEsc(e) {
  if (!folhaAcesso.value) return;
  if (e.key === 'Escape') { cancelarAcesso(); return; }
  if (e.key === 'Tab') { // prende o Tab dentro da folha
    const f = document.querySelector('[data-confirmar]');
    const itens = f ? [...f.querySelectorAll('button:not([disabled]), input')] : [];
    if (!itens.length) return;
    const i = itens.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { itens[itens.length - 1].focus(); e.preventDefault(); }
    else if (!e.shiftKey && (i === -1 || i === itens.length - 1)) { itens[0].focus(); e.preventDefault(); }
  }
}
onMounted(() => window.addEventListener('keydown', teclaEsc));
onBeforeUnmount(() => window.removeEventListener('keydown', teclaEsc));
// Teclado de PIN na tela (também aceita o teclado físico).
const DIGITOS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
function tecla(d) { if (senha.value.length < 12) senha.value += d; erro.value = ''; }
function apagarTecla() { senha.value = senha.value.slice(0, -1); }
function teclaFisica(e) {
  if (modo.value !== 'entrar' || !ehPinAcesso || !folhaAcesso.value || etapaAcesso.value !== 'codigo') return;
  if (/^\d$/.test(e.key)) { tecla(e.key); e.preventDefault(); }
  else if (e.key === 'Backspace') { apagarTecla(); e.preventDefault(); }
  else if (e.key === 'Enter' && senha.value.length >= 4) { enviar(); e.preventDefault(); }
}
onMounted(() => window.addEventListener('keydown', teclaFisica));
onBeforeUnmount(() => window.removeEventListener('keydown', teclaFisica));

// Transição login -> Início: a esfera do login cresce e se funde ao orbe principal enquanto o app carrega (até ~600 ms).
const orbeRef = ref(null);
function liberar() {
  // Atalho escolhido na entrada: a rota só é gravada depois da validação, e o app a abre ao carregar.
  const atalho = ATALHOS.find((a) => a.id === intencao.value);
  if (atalho && atalho.rota !== '/') { try { sessionStorage.setItem('sf:abrir-rota', atalho.rota); } catch { /* sem sessão: abre o Início */ } }
  intencao.value = '';
  const r = orbeRef.value ? orbeRef.value.getBoundingClientRect() : null;
  emit('liberado', { rect: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null, html: orbeRef.value ? orbeRef.value.outerHTML : '' });
}

const titulo = computed(() => ({ escolher: 'Boas-vindas', entrar: apelidoSalvo() ? `Olá, ${apelidoSalvo()}` : 'Entrar', criar: 'Novo acesso', redefinir: 'Proteja este aparelho', restaurar: 'Restaurar backup', codigo: 'Esqueci a senha', 'nova-senha': 'Nova senha', chave: 'Código de recuperação' }[modo.value]));
const subtitulo = computed(() => ({
  escolher: '',
  entrar: ehPinAcesso ? 'Digite seu PIN.' : 'Digite sua senha ou PIN.',
  codigo: 'Digite o código de recuperação que você guardou no cadastro.',
  'nova-senha': 'Código aceito. Crie a nova senha.',
  chave: 'Guarde este código. Sem ele e sem a senha, não há como recuperar os dados.',
  criar: recomecoGoogle.value ? 'Crie seu acesso novo: o primeiro backup vai para esta conta Google.' : fluxoGoogle.value ? 'Sem backup nesta conta Google. Crie seu acesso: o primeiro backup vai para ela.' : '',
  redefinir: 'Dados restaurados. Crie a senha deste aparelho.',
  restaurar: 'Escolha uma cópia para continuar.',
}[modo.value]));
// Tela enxuta (13/11): as explicações ficam no "?" ao lado do título, no padrão do sistema.
const ajudaCadastro = computed(() => [
  ...(recomecoGoogle.value ? ['Os backups antigos continuam na conta, fechados com a senha antiga. Eles saem sozinhos conforme os novos chegam.', 'Depois do cadastro, o primeiro backup novo é guardado na conta, criptografado.'] : fluxoGoogle.value ? ['Não encontramos backup do Dagda nesta conta Google. Depois do cadastro, o primeiro backup é guardado nela, criptografado.'] : []),
  fluxoGoogle.value
    ? 'A senha pode ser um PIN de 4 a 12 números ou uma senha com 6 ou mais caracteres. Ela protege o app e também o backup: prefira um PIN de 6 números ou mais.'
    : 'A senha pode ser um PIN de 4 a 12 números ou uma senha com 6 ou mais caracteres. Ela protege o app neste aparelho. Um PIN de 6 números ou mais é mais seguro.',
  fluxoGoogle.value ? 'Seus dados ficam no aparelho e, criptografados, no seu backup.' : 'Seus dados ficam só no aparelho.',
  'Guarde a senha e o código de recuperação em um cofre. Se perder os dois, não será possível recuperar os dados.',
]);

async function enviar() {
  erro.value = '';
  carregando.value = true;
  try {
    if (modo.value === 'entrar') {
      const ok = await verificarSenha(senha.value);
      if (!ok) { erro.value = ehPinAcesso ? 'PIN incorreto.' : 'Senha incorreta.'; senha.value = ''; iniciarEspera(); return; }
      // Cadastro antigo, sem código de recuperação: gera agora e mostra antes de entrar.
      if (codigoRecuperacaoPendente()) { codigoNovo.value = await gerarNovoCodigo(); modo.value = 'chave'; return; }
    } else if (modo.value === 'codigo') {
      await entrarComCodigo(codigoDigitado.value);
      senha.value = ''; confirmacao.value = ''; modo.value = 'nova-senha'; return;
    } else if (modo.value === 'nova-senha') {
      const e = validarNovaSenha(senha.value);
      if (e) { erro.value = e; return; }
      if (senha.value !== confirmacao.value) { erro.value = 'A confirmação não é igual à senha ou PIN.'; return; }
      await redefinirSenhaComCodigo(senha.value);
      liberar(); return;
    } else {
      const ea = validarApelido(apelido.value);
      if (ea) { erro.value = ea; return; }
      const e = validarNovaSenha(senha.value);
      if (e) { erro.value = e; return; }
      if (senha.value !== confirmacao.value) { erro.value = 'A confirmação não é igual à senha ou PIN.'; return; }
      const primeiro = modo.value === 'criar';
      const restaurado = modo.value === 'redefinir';
      if (restaurado) { adotarMestra(null, null); await adotarMestraGuardada(); }
      await criarSenha(senha.value, apelido.value.trim());
      if (restaurado) { await aplicarRecAdotado(); await descartarMestraGuardada(); }
      if (primeiro) marcarPrimeiroCadastro();
      if (!perfil.nome) perfil.nome = apelido.value.trim();
      try { sessionStorage.removeItem('sf:pos-restauro'); } catch { /* ignora */ }
      const idNuvem = (() => { try { return sessionStorage.getItem('sf:pos-restauro-nuvem'); } catch { return null; } })();
      if (idNuvem && PROVEDORES[idNuvem]) {
        oferta.value = { id: idNuvem, bioOk: await biometriaSuportada(), bio: true, auto: true };
        return;
      }
      // Primeiro cadastro (ou backup antigo sem código): mostra o código de recuperação antes de entrar.
      if (codigoRecuperacaoPendente()) { codigoNovo.value = await gerarNovoCodigo(); modo.value = 'chave'; return; }
      await primeiroBackupGoogle();
    }
    liberar();
  } catch (e) {
    erro.value = e.message || 'Não foi possível continuar.';
    iniciarEspera();
  } finally { carregando.value = false; }
}

// Código de recuperação: gerado no cadastro (ou no 1º acesso de quem cadastrou antes dele existir).
const codigoNovo = ref('');
const codigoDigitado = ref('');
let entrando = false;
async function codigoGuardado() {
  if (entrando) return; // toque duplo em "Entrar no app"
  entrando = true;
  try { await confirmarCodigoGuardado(); await primeiroBackupGoogle(); liberar(); } catch (e) { entrando = false; throw e; }
}
function abrirCodigo() { erro.value = ''; codigoDigitado.value = ''; modo.value = 'codigo'; }

// Depois de restaurar pela nuvem (aparelho novo): oferece biometria e backup automático nessa nuvem.
const oferta = ref(null);
async function concluirOferta() {
  const o = oferta.value; erro.value = ''; carregando.value = true;
  try {
    if (o.bioOk && o.bio) { try { await ativarBiometria(); } catch (e) { erro.value = e.message + ' Você pode ativar depois em Perfil > Segurança.'; } }
    if (o.auto) { configBackup.ultimoDestino = o.id; configBackup.automatico = true; if (configBackup.intervalo === 'desligado') configBackup.intervalo = 'semanal'; salvarConfig(); }
    try { sessionStorage.removeItem('sf:pos-restauro-nuvem'); } catch { /* ignora */ }
    if (codigoRecuperacaoPendente()) { codigoNovo.value = await gerarNovoCodigo(); oferta.value = null; modo.value = 'chave'; return; }
    liberar();
  } finally { carregando.value = false; }
}

// ---- Restaurar backup (a partir do "Esqueci a senha" ou de um aparelho novo) ----
const arquivo = ref(null);
const senhaBackup = ref('');
const dadosPrevia = ref(null);


// Folha "Restaurar Backup": restauração local (arquivo) ou Nuvem (Drive, Proton, OneDrive, Mega). Sem OAuth nem servidor:
// em todos os casos abre o seletor de arquivos do aparelho; o app da nuvem instalado aparece nele.
const folha = ref(false);
const origemRestauro = ref('');
// Nuvens com login (só aparecem se o Client ID/App key estiver configurado) e as que usam o seletor de arquivos.
const COM_LOGIN = computed(() => Object.keys(PROVEDORES).filter((id) => PROVEDORES[id].configurado()));
const nuvensAbertas = ref(false);
// "Entrar com Google / Microsoft / Dropbox": login OAuth, acha sozinho o backup mais recente e pede só a senha do backup.
const googleSemBackup = ref(false); // anotação 107: falta enviar o primeiro backup
const fluxoGoogle = ref(false);     // textos e botões do cadastro vindo do Google sem backup
// Anotação 108: perdeu a senha e o código → apagar tudo e recomeçar (alerta grave + digitar APAGAR).
const zerarAberto = ref(false);
const zerarGoogle = ref(false);   // veio de "Não lembro a senha deste backup" na recuperação pelo Google
const recomecoGoogle = ref(false); // cadastro novo numa conta Google que já tem backups antigos
const zerando = ref(false);
const erroZerar = ref('');
function abrirZerar(google = false) { zerarGoogle.value = google; erroZerar.value = ''; zerarAberto.value = true; }
async function confirmarZerar() {
  if (zerando.value) return; // toque duplo
  erroZerar.value = '';
  // Aparelho sem acesso criado (ex.: celular novo) vindo do Google: não há dado local para apagar.
  // Segue direto para o cadastro novo; o primeiro backup vai para a conta já conectada (anotação 107).
  if (zerarGoogle.value && !configurada()) {
    zerarAberto.value = false;
    backupsEncontrados.value = []; provedorEscolhido.value = null; nuvemRestauro.value = null; arquivo.value = null; dadosPrevia.value = null; origemRestauro.value = ''; erro.value = '';
    googleSemBackup.value = true; fluxoGoogle.value = true; recomecoGoogle.value = true; senha.value = ''; confirmacao.value = ''; modo.value = 'criar';
    return;
  }
  zerando.value = true;
  try { await apagarTudo(); } // recarrega o app na tela de boas-vindas
  catch (e) { erroZerar.value = e.message || 'Não foi possível apagar.'; zerando.value = false; }
}
const enviandoPrimeiro = ref(false);
// O primeiro backup vai para a conta Google já conectada. Se falhar, a entrada não trava: o destino fica marcado
// e o lembrete de backup oferece de novo.
async function primeiroBackupGoogle() {
  if (!googleSemBackup.value || enviandoPrimeiro.value) return;
  googleSemBackup.value = false; // um envio só, mesmo com toque duplo
  enviandoPrimeiro.value = true; carregando.value = true;
  let resultado = 'falhou';
  try {
    // Sem sessão Google válida, não abre janela de conta neste momento: fica para Dados e backup.
    if (!PROVEDORES.google.temToken()) throw new Error('sessão Google expirada');
    // Rede que não responde não pode prender a pessoa na tela: limite de 45 s.
    await Promise.race([enviarNuvem('google'), new Promise((_, rej) => setTimeout(() => rej(new Error('tempo esgotado')), 45000))]);
    resultado = 'ok';
  } catch (e) {
    configBackup.ultimoDestino = 'google'; salvarConfig();
  } finally {
    // O aviso aparece quando o app termina de abrir (AppLayout), para não se perder na troca de tela.
    try { sessionStorage.setItem('sf:primeiro-backup', resultado); } catch { /* sem sessão: segue sem aviso */ } googleSemBackup.value = false; enviandoPrimeiro.value = false; carregando.value = false; }
}
const backupsEncontrados = ref([]);
const provedorEscolhido = ref(null);
const nuvemRestauro = ref(null); // { id, nome, data }
const ROTULO_ENTRAR = { google: 'Google', microsoft: 'Microsoft', dropbox: 'Dropbox' };
const fmtData = (t) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
async function entrarNuvem(id) {
  const p = PROVEDORES[id];
  erro.value = ''; carregando.value = true; dadosPrevia.value = null; arquivo.value = null; senhaBackup.value = '';
  try {
    await conectarNuvem(id, { restaurar: true });
    const itens = await listarBackupsNuvem(id, { restaurar: true });
    // Anotação 107: primeiro acesso pelo Google sem backup na conta → cadastro de apelido e senha, e o primeiro
    // backup vai para essa conta. Sem trocar de conta nem restaurar por arquivo nesse momento (decisão do dono).
    if (!itens.length && id === 'google' && !configurada()) {
      googleSemBackup.value = true; fluxoGoogle.value = true; folha.value = false; senha.value = ''; confirmacao.value = ''; modo.value = 'criar';
      return;
    }
    if (!itens.length) throw new Error(`Não encontramos backups do app na sua conta ${p.nome}. Confira se entrou na conta certa.`);
    backupsEncontrados.value = itens; provedorEscolhido.value = id;
    folha.value = false; modo.value = 'restaurar'; origemRestauro.value = p.nome;
  } catch (e) { if (!(e && e.codigo === 'cancelado')) { erro.value = e.message; folha.value = false; modo.value = 'restaurar'; origemRestauro.value = ''; } }
  finally { carregando.value = false; }
}
async function selecionarBackup(item) {
  erro.value = ''; carregando.value = true; dadosPrevia.value = null; senhaBackup.value = ''; arquivo.value = null;
  try {
    const id = provedorEscolhido.value;
    arquivo.value = await abrirBackupNuvem(id, item);
    nuvemRestauro.value = { id, nome: PROVEDORES[id].nome, data: item.data };

  } catch (e) { erro.value = e.message; } finally { carregando.value = false; }
}
const escolher = (ev, origem = '') => escolherArquivo(ev.target.files && ev.target.files[0], origem);
async function escolherArquivo(f, origem = '') {
  erro.value = '';
  dadosPrevia.value = null;
  if (!f) return;
  arquivo.value = null;
  nuvemRestauro.value = null; backupsEncontrados.value = []; provedorEscolhido.value = null; senhaBackup.value = '';
  if (folha.value) { folha.value = false; modo.value = 'restaurar'; origemRestauro.value = origem; }
  try {
    arquivo.value = await lerArquivo(f);

  } catch (e) { erro.value = e.message; arquivo.value = null; }
}
async function receberRestauro(r) { senhaBackup.value = r.senha; dadosPrevia.value = r; await restaurarAgora(); }
async function restaurarAgora() {
  erro.value = '';
  carregando.value = true;
  try {
    const dados = dadosPrevia.value.dados;
    const nome = String(dados.perfil?.nome || dados.usuario?.nome || 'Eu').trim().slice(0, 30) || 'Eu';
    // Um código de recuperação não deve virar a senha de acesso. Backups sem cifra também pedem uma senha nova.
    const podeReusar = arquivo.value.cifrado && !codigoValido(senhaBackup.value) && !validarNovaSenha(senhaBackup.value);
    await guardarMestraParaAdotar(dados);
    await restaurar(dados, 'substituir');
    Object.assign(perfil, { nome, email: '', foto: '', cor: 'azul', figurinha: '', ...(dados.perfil || {}), nome });
    localStorage.setItem('sf:perfil', JSON.stringify({ ...perfil }));
    if (podeReusar) {
      // Preserva a chave do backup e o código de recuperação, com a mesma senha que acabou de abrir o arquivo.
      adotarMestra(null, null);
      await adotarMestraGuardada();
      await criarSenha(senhaBackup.value, nome);
      await aplicarRecAdotado();
      await descartarMestraGuardada();
      sessionStorage.removeItem('sf:pos-restauro');
    } else {
      sessionStorage.setItem('sf:pos-restauro', '1');
    }
    await recarregarApp();
  } catch (e) { erro.value = e.message; } finally { carregando.value = false; }
}
function abrirRestaurar() { erro.value = ''; modo.value = 'restaurar'; }
function voltar() {
  googleSemBackup.value = false; fluxoGoogle.value = false; recomecoGoogle.value = false; // saiu do cadastro vindo do Google: nenhum backup é enviado
  senha.value = ''; confirmacao.value = ''; nuvemRestauro.value = null; backupsEncontrados.value = []; provedorEscolhido.value = null; erro.value = ''; arquivo.value = null; dadosPrevia.value = null; origemRestauro.value = ''; modo.value = configurada() ? 'entrar' : 'escolher'; }
const rotulosTabela = { contas: 'contas', cartoes: 'cartões', transacoes: 'transações', dividas: 'dívidas', lancamentos_cartao: 'compras no cartão', metas_reserva: 'metas', categorias_orcamento: 'categorias de saída', categorias_receita: 'categorias de entrada' };
const resumo = computed(() => dadosPrevia.value ? Object.entries(dadosPrevia.value.contagens).filter(([, n]) => n).map(([t, n]) => `${n} ${rotulosTabela[t] || t.replace(/_/g, ' ')}`) : []);
</script>

<template>
  <div class="acesso-raiz">
  <!-- Entrada habitual (anotação 111): painel com esfera, frase e atalhos; atrás, a faixa "Acessar" -->
  <div v-if="modo === 'entrar'" class="entrada" data-entrada>
    <section class="entrada-painel">
      <header class="entrada-topo">
        <span class="entrada-marca">Dagda Capital</span>
        <AjudaSecao titulo="Sobre o Dagda" :texto="AJUDA_ENTRADA" />
      </header>
      <!-- Celular: tudo em coluna. Computador e tablet deitado: esfera à esquerda, frase e atalhos à direita. -->
      <div class="entrada-corpo">
        <div ref="orbeRef" class="orbe-entrada"><MarcaDagda completa :saudacao="saudacao" :nome="nomeEntrada" /></div>
        <div class="entrada-lado">
          <p class="entrada-frase">Seu dinheiro,<br />em sintonia com você.</p>
          <nav class="atalhos" aria-label="Atalhos">
            <button v-for="a in ATALHOS" :key="a.id" type="button" class="atalho" :data-atalho="a.id" @click="abrirAcesso(a.id)">
              <component :is="a.icone" :size="24" :stroke-width="1.7" aria-hidden="true" />
              <span>{{ a.rotulo }}</span>
            </button>
          </nav>
        </div>
      </div>
    </section>
    <button type="button" class="entrada-acessar" data-acessar @click="abrirAcesso('')">
      <span>Acessar</span><ChevronRight :size="22" :stroke-width="2" aria-hidden="true" />
    </button>
  </div>

  <div v-else class="tela-acesso" :class="['modo-' + modo, { 'com-boas-vindas': boasVindas }]">
    <section class="painel-hero">
      <div ref="orbeRef" class="orbe-entrada"><MarcaDagda completa /></div>
    </section>

    <section class="painel-form">
      <div v-if="modo === 'escolher'" class="formulario boas-vindas" data-escolher-acesso>
        <h1>{{ titulo }}</h1>
        <p v-if="subtitulo" class="subtitulo">{{ subtitulo }}</p>
        <button v-if="PROVEDORES.google.configurado()" type="button" data-entrar-google :disabled="carregando" @click="entrarNuvem('google')">{{ carregando ? 'Buscando backups…' : 'Entrar com Google Drive' }}</button>
        <button type="button" class="restaurar" @click="folha = true">Restaurar meu Dagda</button>
        <span class="texto-cadastro">Com a senha do seu backup.<AjudaSecao titulo="Restaurar meu Dagda" :texto="['O Google localiza suas cópias na área oculta e na pasta antiga Dagda Capital. Isso não substitui a senha do backup.', 'Os arquivos antigos são preservados. Nenhum novo cadastro é necessário para restaurar.']" /></span>
        <button type="button" class="link sublinhado" @click="modo = 'criar'">Criar acesso novo</button>
        <p v-if="erro" class="mensagem-erro" role="alert">{{ erro }}</p>
      </div>

      <!-- Criar / redefinir após restaurar / nova senha pelo código -->
      <form v-else-if="['criar', 'redefinir', 'nova-senha'].includes(modo) && !oferta" class="formulario" data-form-senha @submit.prevent="enviar">
        <h1 class="titulo-ajuda">{{ titulo }}<AjudaSecao titulo="Sobre a senha" :texto="ajudaCadastro" /></h1>
        <p v-if="subtitulo" class="subtitulo">{{ subtitulo }}</p>
        <label v-if="modo === 'criar'" class="campo">
          <span>Apelido</span>
          <input v-model="apelido" type="text" autocomplete="nickname" maxlength="30" required placeholder="Seu nome no app" autofocus />
        </label>
        <label class="campo">
          <span>Senha ou PIN</span>
          <input v-model="senha" type="password" autocomplete="new-password" required placeholder="4+ números ou 6+ caracteres" />
        </label>
        <label class="campo">
          <span>Repita a senha ou PIN</span>
          <input v-model="confirmacao" type="password" autocomplete="new-password" required placeholder="••••••••" />
        </label>
        <p v-if="erro" class="mensagem-erro" role="alert">{{ erro }}</p>
        <button type="submit" :disabled="carregando">{{ carregando ? 'Aguarde…' : 'Salvar senha e entrar' }}</button>
        <button v-if="modo === 'criar'" type="button" class="link" @click="voltar">Voltar</button>
        <button v-if="modo === 'nova-senha'" type="button" class="link" @click="voltar">Cancelar</button>
      </form>

      <!-- Esqueci a senha: código de recuperação -->
      <form v-else-if="modo === 'codigo'" class="formulario" data-esqueci @submit.prevent="enviar">
        <h1>{{ titulo }}</h1>
        <p v-if="subtitulo" class="subtitulo">{{ subtitulo }}</p>
        <label class="campo">
          <span>Código de recuperação</span>
          <input v-model="codigoDigitado" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" required placeholder="ABCD-EFGH-JKLM-NPQR-STUV-WXYZ" class="campo-codigo" autofocus />
        </label>
        <p v-if="espera > 0" class="mensagem-erro">Muitas tentativas. Aguarde {{ espera }}s.</p>
        <p v-if="erro" class="mensagem-erro" role="alert">{{ erro }}</p>
        <button type="submit" :disabled="carregando || espera > 0 || !codigoDigitado">{{ carregando ? 'Conferindo…' : 'Continuar' }}</button>
        <p class="texto-cadastro">Não tem o código? Restaure um backup.<AjudaSecao titulo="Sem senha e sem código" :texto="['O backup abre com a senha da época ou com o código de recuperação.', 'Se você não tem nenhum dos dois, só resta começar do zero: os dados deste aparelho são apagados. O Dagda não guarda cópia em servidor.']" /></p>
        <div class="links-ajuda">
          <button type="button" class="link" @click="voltar">Voltar</button>
          <span aria-hidden="true">·</span>
          <button type="button" class="link" @click="folha = true"><DatabaseBackup :size="16" :stroke-width="2" /> Restaurar backup</button>
        </div>
        <button type="button" class="link perigo" data-comecar-zero @click="abrirZerar(false)">Começar do zero</button>
      </form>

      <!-- Código de recuperação recém-gerado -->
      <div v-else-if="modo === 'chave'" class="formulario">
        <h1>{{ titulo }}</h1>
        <ChaveRecuperacao :codigo="codigoNovo" rotulo-continuar="Entrar no app" @guardado="codigoGuardado" />
        <p v-if="enviandoPrimeiro" class="texto-cadastro" role="status" data-primeiro-backup>Guardando o primeiro backup na sua conta Google…</p>
      </div>

      <div v-else-if="oferta" class="formulario" data-oferta>
        <h1>Restaurado!</h1>
        <p class="subtitulo">Seu acesso foi criado. Quer deixar o app mais prático neste aparelho?</p>
        <label v-if="oferta.bioOk" class="oferta"><input v-model="oferta.bio" type="checkbox" /><span><b>Desbloquear com biometria</b><small>digital, rosto ou PIN do celular; a senha continua valendo</small></span></label>
        <label class="oferta"><input v-model="oferta.auto" type="checkbox" /><span><b>Backup automático no {{ PROVEDORES[oferta.id].nome }}</b><small>envia sozinho ao abrir o app quando passar o prazo</small></span></label>
        <p v-if="erro" class="mensagem-erro" role="alert">{{ erro }}</p>
        <button type="button" :disabled="carregando" @click="concluirOferta">Continuar</button>
      </div>

      <div v-else class="formulario">
        <h1>{{ titulo }}</h1>
        <p v-if="subtitulo" class="subtitulo">{{ subtitulo }}</p>
        <p v-if="origemRestauro" class="origem">Origem: {{ origemRestauro }}</p>
        <p v-if="nuvemRestauro" class="origem" data-backup-recente>Backup escolhido: {{ fmtData(nuvemRestauro.data) }}</p>
        <ListaBackups contexto-entrada v-if="backupsEncontrados.length" :itens="backupsEncontrados" :ocupado="carregando" @selecionar="selecionarBackup" />
        <label v-if="!provedorEscolhido" class="campo">
          <span>Arquivo de backup</span>
          <input type="file" @change="escolher" />
        </label>
        <p v-if="erro" class="mensagem-erro" role="alert">{{ erro }}</p>
        <button v-if="provedorEscolhido === 'google' && backupsEncontrados.length" type="button" class="link perigo" data-nao-lembro :disabled="carregando" @click="abrirZerar(true)">Não lembro a senha deste backup</button>
        <button type="button" class="link" @click="voltar">Voltar</button>
      </div>
    </section>
    <footer class="rodape-acesso">
      <button v-if="boasVindas && !jaInstalado" type="button" class="instalar-discreto" @click="instalar"><Download :size="18" :stroke-width="2" aria-hidden="true" /> {{ ehApple() ? 'Como instalar' : 'Instalar aplicativo' }}</button>
      <AssinaturaAlt compacta uma-linha estudio="Alt Design Criativo" class="assinatura-acesso" />
    </footer>
  </div>

    <!-- Folha "Confirme que é você": abre ao tocar em Acessar ou num atalho -->
    <Teleport to="body">
      <div v-if="folhaAcesso" class="folha-fundo" @pointerdown="fundoAcesso.inicio" @click="fundoAcesso.fim">
        <div class="folha folha-acesso" role="dialog" aria-modal="true" aria-labelledby="titulo-confirmar" data-confirmar>
          <span class="alca" aria-hidden="true"></span>
          <template v-if="etapaAcesso === 'bio'">
            <button type="button" class="selo-bio" :aria-label="carregando ? 'Aguardando a biometria' : 'Tentar a biometria de novo'" :disabled="carregando" @click="entrarComBiometria()"><Fingerprint :size="34" :stroke-width="1.6" aria-hidden="true" /></button>
            <h2 id="titulo-confirmar">Confirme que é você</h2>
            <p class="subtitulo">{{ carregando ? 'Use a biometria do aparelho.' : 'Toque na digital para tentar de novo.' }}</p>
            <p v-if="erro" class="mensagem-erro" role="alert">{{ erro }}</p>
            <div class="folha-botoes">
              <button type="button" data-usar-codigo @click="usarCodigo">{{ ehPinAcesso ? 'Usar PIN' : 'Usar senha' }}</button>
              <button type="button" class="secundario" @click="cancelarAcesso">Cancelar</button>
            </div>
          </template>
          <form v-else class="formulario entrar" data-login @submit.prevent="enviar">
            <h2 id="titulo-confirmar">Confirme que é você</h2>
            <p v-if="subtitulo" class="subtitulo">{{ subtitulo }}</p>
            <template v-if="ehPinAcesso">
              <div class="pontos" :class="{ erro: !!erro }" aria-live="polite" :aria-label="`${senha.length} dígitos digitados`">
                <span v-for="n in Math.max(4, senha.length)" :key="n" :class="{ cheio: n <= senha.length }"></span>
              </div>
              <div class="teclado" role="group" aria-label="Teclado do PIN">
                <button v-for="d in DIGITOS" :key="d" type="button" class="tecla" :disabled="carregando || espera > 0" @click="tecla(d)">{{ d }}</button>
                <button v-if="bioDisponivel" type="button" class="tecla icone" aria-label="Entrar com biometria" title="Biometria" :disabled="carregando" @click="entrarComBiometria()"><Fingerprint :size="24" :stroke-width="1.8" /></button>
                <span v-else></span>
                <button type="button" class="tecla" :disabled="carregando || espera > 0" @click="tecla('0')">0</button>
                <button type="button" class="tecla icone" aria-label="Apagar" :disabled="!senha" @click="apagarTecla"><Delete :size="22" :stroke-width="1.8" /></button>
              </div>
            </template>
            <label v-else class="campo">
              <span class="so-leitor">Senha ou PIN</span>
              <div class="com-bio">
                <input v-model="senha" type="password" autocomplete="current-password" required placeholder="Senha ou PIN" autofocus />
                <button v-if="bioDisponivel" type="button" class="bio-mini" aria-label="Entrar com biometria" title="Biometria" :disabled="carregando" @click="entrarComBiometria()"><Fingerprint :size="22" :stroke-width="1.8" /></button>
              </div>
            </label>
            <p v-if="espera > 0" class="mensagem-erro">Muitas tentativas. Aguarde {{ espera }}s.</p>
            <p v-if="erro" class="mensagem-erro" role="alert">{{ erro }}</p>
            <div class="folha-botoes">
              <button type="submit" :disabled="carregando || espera > 0 || (ehPinAcesso && senha.length < 4)">{{ carregando ? 'Aguarde…' : 'Entrar' }}</button>
              <button type="button" class="secundario" @click="cancelarAcesso">Cancelar</button>
            </div>
            <div class="links-ajuda">
              <button type="button" class="link" @click="sairDaFolha(abrirCodigo)"><KeyRound :size="16" :stroke-width="2" /> Esqueci a senha</button>
              <span aria-hidden="true">·</span>
              <button type="button" class="link" @click="sairDaFolha(() => { folha = true; })"><DatabaseBackup :size="16" :stroke-width="2" /> Restaurar backup</button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>

    <ComecarDoZeroModal v-model:aberto="zerarAberto" :google="zerarGoogle" :executando="zerando" :erro="erroZerar" @confirmar="confirmarZerar" />
    <RestaurarBackupModal :arquivo="arquivo" :executando="carregando" :erro-executar="erro" @fechar="arquivo = null; dadosPrevia = null; erro = ''" @restaurar="receberRestauro" />
    <Teleport to="body">
      <div v-if="folha" class="folha-fundo" @pointerdown="fundoFolha.inicio" @click="fundoFolha.fim">
        <div class="folha" role="dialog" aria-modal="true" aria-label="Restaurar Backup">
          <header><h2>Restaurar Backup</h2><button type="button" class="fechar" aria-label="Fechar" @click="folha = false"><X :size="20" :stroke-width="2" /></button></header>
          <OrigemBackup modo="restaurar" :ocupado="carregando" @arquivo="(f) => escolherArquivo(f, 'Arquivo local')" @nuvem="entrarNuvem" />
        </div>
      </div>
    </Teleport>
    <InstrucoesInstalacao :aberto="mostrarInstrucoes" :previa="ehPrevia" @fechar="mostrarInstrucoes = false" />
  </div>
</template>

<style scoped>
.tela-acesso { min-height: 100%; display: grid; grid-template-columns: 1.1fr 1fr; background: var(--cor-fundo); color: var(--cor-texto); overflow: auto; }
.painel-hero { background: var(--cor-fundo-sidebar); border-right: 1px solid var(--cor-borda); display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; padding: 48px 32px; gap: 20px; overflow: hidden; }
.orbe-entrada { width: min(72vw, 42vh, 360px); aspect-ratio: 1; flex: none; margin-inline: auto; }
.titulo-hero { font-family: var(--fonte-display); font-weight: 700; font-size: clamp(24px, 3vw, 32px); }
.frase-hero { max-width: 34ch; font-size: 17px; line-height: 1.5; opacity: 0.9; margin: 0; }
.painel-form { display: flex; align-items: center; justify-content: center; padding: 40px 24px; }
.formulario { width: 100%; max-width: 360px; display: flex; flex-direction: column; gap: 16px; }
.formulario h1 { font-family: var(--fonte-display); font-size: 28px; margin: 0; }
.subtitulo { margin: -8px 0 4px; color: var(--cor-texto-suave); font-size: 14px; line-height: 1.45; }
.campo { display: flex; flex-direction: column; gap: 6px; font-size: 14px; font-weight: 500; }
.campo input { font-family: var(--fonte-texto); font-size: 15px; padding: 11px 14px; border-radius: 10px; border: 1px solid var(--cor-borda); background: var(--cor-fundo-elevado); color: var(--cor-texto); min-height: 44px; }
.campo input:focus-visible { outline: 2px solid var(--cor-primaria); outline-offset: 1px; }
.aviso-senha { margin: 0; font-size: 13px; color: var(--cor-texto-suave); line-height: 1.4; }
.mensagem-erro { margin: 0; padding: 10px 12px; border-radius: 10px; background: color-mix(in srgb, var(--cor-alerta) 12%, transparent); color: var(--cor-alerta); font-size: 14px; }
.previa { padding: 12px 14px; border-radius: 12px; border: 1px solid var(--cor-borda); background: var(--cor-fundo-elevado); font-size: 14px; }
.previa ul { margin: 6px 0; padding-left: 18px; }
.previa small { color: var(--cor-texto-suave); }
button { font-family: var(--fonte-texto); font-weight: 600; font-size: 15px; padding: 12px 16px; min-height: 46px; border-radius: 10px; border: none; background: var(--cor-primaria); color: #fff; cursor: pointer; transition: background 0.15s ease; }
button:hover:not(:disabled) { background: var(--cor-primaria-hover); }
button:disabled { opacity: 0.6; cursor: default; }
button.link { background: transparent; color: var(--cor-texto-suave); font-weight: 500; min-height: 40px; }
button.link:hover:not(:disabled) { background: var(--cor-realce); color: var(--cor-texto); }
button.secundario { background: var(--cor-fundo-elevado); color: var(--cor-texto); border: 1px solid var(--cor-borda); }
@media (max-width: 860px) {
  .tela-acesso { grid-template-columns: 1fr; grid-template-rows: auto 1fr; height: auto; }
  .painel-hero { flex: none; border-right: none; border-bottom: 1px solid var(--cor-borda); padding: 24px 24px 16px; gap: 8px; }
  .orbe-entrada { width: min(72vw, 34vh, 240px); }
  .frase-hero { font-size: 14px; }
  .painel-form { align-items: flex-start; padding: 24px 20px calc(24px + env(safe-area-inset-bottom, 0px)); }
}

.beneficios { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-direction: column; gap: 10px; text-align: left; }
.beneficios li { display: flex; align-items: center; gap: 10px; font-size: 14.5px; }
.beneficios li svg { color: var(--cor-primaria); flex: none; }
button.instalar { background: linear-gradient(135deg, #5e18d8, #1597a8); border-color: transparent; color: #fff; display: inline-flex; align-items: center; justify-content: center; gap: 8px; margin-top: 6px; }
.dica-instalar { margin: 0; max-width: 34ch; font-size: 13px; line-height: 1.45; color: var(--cor-texto-suave); }
.dica-instalar.forte { color: var(--cor-texto); }
button.bio { display: flex; align-items: center; justify-content: center; gap: 10px; }
@media (max-width: 860px) {
  .beneficios li { font-size: 13.5px; }
  .beneficios { gap: 6px; }
}
.link.perigo { color: var(--cor-grave); }
.titulo-ajuda { display: flex; align-items: center; gap: 6px; }
.texto-cadastro { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--cor-texto-suave); }
.origem { margin: -6px 0 0; font-size: 13px; color: var(--cor-texto-suave); }
button.restaurar { display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 50px; background: color-mix(in srgb, var(--cor-primaria) 12%, transparent); color: var(--cor-interface-link); border: 1.5px solid var(--cor-interface-link); font-weight: 700; }
button.restaurar:hover:not(:disabled) { background: color-mix(in srgb, var(--cor-primaria) 22%, transparent); }
.folha-fundo { position: fixed; inset: 0; z-index: 1000; background: rgba(0, 0, 0, 0.55); display: flex; align-items: flex-end; justify-content: center; }
.folha { width: 100%; max-width: 460px; background: var(--cor-fundo-elevado); color: var(--cor-texto); border: 1px solid var(--cor-borda); border-radius: 20px 20px 0 0; padding: 18px 18px calc(22px + env(safe-area-inset-bottom, 0px)); display: flex; flex-direction: column; gap: 12px; max-height: 90vh; overflow: auto; }
@media (min-width: 700px) { .folha-fundo { align-items: center; } .folha { border-radius: 20px; } }
.folha header { display: flex; align-items: center; justify-content: space-between; }
.folha h2 { margin: 0; font-family: var(--fonte-display); font-size: 20px; }
.folha h3 { margin: 4px 2px -4px; font-size: 12px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--cor-texto-suave); }
.fechar { width: 40px; min-height: 40px; padding: 0; background: transparent; color: var(--cor-texto-suave); display: inline-flex; align-items: center; justify-content: center; }
.opcao { position: relative; display: flex; align-items: center; gap: 14px; min-height: 58px; padding: 8px 12px; border-radius: 14px; border: 1px solid var(--cor-borda); background: var(--cor-fundo); cursor: pointer; }
.opcao:hover, .opcao:focus-within { background: var(--cor-realce); }
.opcao input[type=file] { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; height: 100%; font-size: 0; }
.opcao .icone { width: 40px; height: 40px; border-radius: 12px; display: flex; align-items: center; justify-content: center; background: color-mix(in srgb, var(--cor-primaria) 14%, transparent); color: var(--cor-primaria); flex: none; }
.opcao .texto { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.opcao .texto b { font-size: 15px; font-weight: 600; }
.opcao .texto small { font-size: 12.5px; color: var(--cor-texto-suave); }
.opcao.entrar { width: 100%; text-align: left; font: inherit; color: inherit; }
.opcao.entrar:disabled { opacity: 0.6; }
.oferta { display: flex; gap: 12px; align-items: flex-start; padding: 12px; border: 1px solid var(--cor-borda); border-radius: 12px; font-size: 14px; }
.oferta input { width: 22px; height: 22px; accent-color: var(--cor-primaria); flex: none; }
.oferta span { display: flex; flex-direction: column; gap: 2px; }
.oferta small { color: var(--cor-texto-suave); font-size: 12.5px; }
.nuvens { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.opcao .seta { margin-left: auto; color: var(--cor-texto-suave); transition: transform 0.15s ease; }
.opcao .seta.aberta { transform: rotate(180deg); }
button.opcao { color: var(--cor-texto); background: var(--cor-fundo); font-weight: 400; justify-content: flex-start; }
button.opcao:hover:not(:disabled) { background: var(--cor-realce); }
button.bio-principal { display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 56px; font-size: 16px; background: linear-gradient(135deg, #5e18d8, #1597a8); color: #fff; box-shadow: 0 6px 18px color-mix(in srgb, #5e18d8 35%, transparent); }
button.bio-principal:hover:not(:disabled) { background: linear-gradient(135deg, #6c2be6, #1aa9bb); }
.ou-senha { margin: 0; display: flex; align-items: center; gap: 10px; font-size: 12.5px; color: var(--cor-texto-suave); }
.ou-senha::before, .ou-senha::after { content: ''; flex: 1; height: 1px; background: var(--cor-borda); }
.opcao.nuvem { min-height: 52px; padding: 6px 10px; gap: 10px; }
.opcao.nuvem .icone { width: 34px; height: 34px; }
.explica { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--cor-texto-suave); }

/* ---- Login rápido (anotação 34): logo maior e centralizada, formulário compacto mais abaixo, biometria discreta ---- */
.so-leitor { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.modo-entrar.tela-acesso { grid-template-columns: 1fr; grid-template-rows: auto auto; align-content: center; min-height: 100dvh; }
.modo-entrar .painel-form { padding-top: 22px !important; }
.modo-entrar .painel-hero { background: none; border: none; padding: max(36px, 7vh) 24px 8px; justify-content: flex-end; }
.modo-entrar .orbe-entrada { width: min(70vw, 40vh, 380px); }
.modo-entrar .painel-form { align-items: flex-start; padding: 12px 24px calc(28px + env(safe-area-inset-bottom, 0px)); }
.formulario.entrar { max-width: 320px; gap: 12px; text-align: center; margin: 0 auto; }
.formulario.entrar h1 { font-size: 22px; }
.formulario.entrar .subtitulo { margin: -6px 0 2px; }
.pontos { display: flex; justify-content: center; gap: 14px; min-height: 18px; margin: 2px 0 4px; }
.pontos span { width: 13px; height: 13px; border-radius: 50%; border: 1.5px solid var(--cor-texto-suave); transition: background 0.12s ease, border-color 0.12s ease, transform 0.12s ease; }
.pontos span.cheio { background: linear-gradient(135deg, #7a3bea, #1597a8); border-color: transparent; transform: scale(1.06); }
.pontos.erro span { border-color: var(--cor-alerta); }
.teclado { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px 18px; justify-items: center; margin: 0 auto; width: 100%; max-width: 280px; }
.teclado > span { display: block; }
button.tecla { width: 68px; height: 68px; min-height: 0; padding: 0; border-radius: 50%; background: var(--cor-fundo-elevado); color: var(--cor-texto); border: 1px solid var(--cor-borda); font: 500 26px var(--fonte-display); display: inline-flex; align-items: center; justify-content: center; }
button.tecla:hover:not(:disabled) { background: var(--cor-realce); }
button.tecla:active:not(:disabled) { transform: scale(0.95); }
button.tecla.icone { background: transparent; border-color: transparent; color: var(--cor-texto-suave); }
.com-bio { display: flex; gap: 8px; }
.com-bio input { flex: 1; min-width: 0; }
button.bio-mini { width: 46px; min-height: 44px; padding: 0; border-radius: 10px; background: transparent; color: var(--cor-texto-suave); border: 1px solid var(--cor-borda); display: inline-flex; align-items: center; justify-content: center; }
button.bio-mini:hover:not(:disabled) { background: var(--cor-realce); color: var(--cor-texto); }
.formulario.entrar button[type=submit] { background: linear-gradient(135deg, #5e18d8, #1597a8); }
.links-ajuda { display: flex; align-items: center; justify-content: center; gap: 2px; flex-wrap: wrap; color: var(--cor-texto-suave); }
.links-ajuda .link { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; font-size: 13.5px; }
.campo-codigo { font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace !important; letter-spacing: 0.05em; text-transform: uppercase; }
@media (max-width: 860px) {
  .modo-entrar .painel-hero { padding-top: max(28px, 6vh); }
  .modo-entrar .orbe-entrada { width: min(66vw, 34vh, 300px); }
  button.tecla { width: 64px; height: 64px; }
}
@media (max-height: 640px) { button.tecla { width: 56px; height: 56px; font-size: 22px; } .teclado { gap: 6px 16px; } }
</style>

<style scoped>
/* ---- Anotação 111: entrada habitual ---- */
.acesso-raiz { min-height: calc(100dvh - var(--altura-faixa-previa, 0px)); background: var(--entrada-faixa); color: var(--cor-texto); }
.acesso-raiz:has(.tela-acesso), .modo-escolher.tela-acesso { background: var(--fundo-acesso, var(--cor-fundo)); }
.entrada { min-height: calc(100dvh - var(--altura-faixa-previa, 0px)); display: flex; flex-direction: column; max-width: 520px; margin: 0 auto; background: var(--entrada-faixa); }
.entrada-painel { flex: 1; display: flex; flex-direction: column; align-items: center; gap: clamp(14px, 2.6vh, 24px); padding: max(16px, env(safe-area-inset-top, 0px)) 18px 22px; background: var(--fundo-acesso, var(--entrada-painel)); border-radius: 0 0 30px 30px; box-shadow: 0 10px 18px -12px rgba(0, 0, 0, 0.4), 0 1px 0 var(--cor-borda); position: relative; z-index: 1; }
.entrada-topo { width: 100%; display: grid; grid-template-columns: 44px 1fr 44px; align-items: center; min-height: 44px; }
.entrada-topo .entrada-marca { grid-column: 2; text-align: center; font-family: Optima, Candara, 'Segoe UI', 'Palatino Linotype', Georgia, serif; font-size: 19px; font-weight: 500; letter-spacing: 0.02em; }
.entrada-topo :deep(.ajuda-secao), .entrada-topo > :last-child { justify-self: end; }
.entrada .orbe-entrada { width: min(74vw, 36vh, 330px); margin-top: clamp(0px, 1.5vh, 14px); }
.entrada-frase { margin: 0; text-align: center; font-family: var(--fonte-display); font-size: clamp(17px, 4.6vw, 20px); line-height: 1.35; font-weight: 500; color: var(--cor-texto); }
.atalhos { width: 100%; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-top: auto; }
button.atalho { min-height: 88px; padding: 12px 4px 10px; border-radius: 16px; background: var(--entrada-atalho); color: var(--cor-texto); border: 1px solid var(--cor-borda); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; font-family: var(--fonte-texto); font-size: 12.5px; font-weight: 600; line-height: 1.2; text-align: center; }
button.atalho:hover:not(:disabled) { background: var(--cor-realce); }
button.atalho:focus-visible, button.entrada-acessar:focus-visible { outline: 2px solid var(--cor-interface-link); outline-offset: 2px; }
button.atalho svg { color: var(--cor-interface-link); }
button.entrada-acessar { display: flex; align-items: center; justify-content: space-between; width: 100%; min-height: 0; padding: calc(30px + 17px) 26px max(17px, env(safe-area-inset-bottom, 0px)); margin-top: -30px; border-radius: 0; background: transparent; color: var(--cor-texto); font-family: var(--fonte-display); font-size: 18px; font-weight: 600; }
button.entrada-acessar:hover:not(:disabled) { background: transparent; color: var(--cor-interface-link); }
.entrada-corpo { flex: 1; width: 100%; display: flex; flex-direction: column; align-items: center; gap: clamp(14px, 2.6vh, 24px); }
.entrada-lado { flex: 1; width: 100%; display: flex; flex-direction: column; align-items: center; gap: clamp(14px, 2.6vh, 24px); }
/* Tablet em pé: a mesma coluna do celular, maior, num cartão centralizado. */
@media (min-width: 700px) {
  .acesso-raiz:has(.entrada) { display: grid; place-items: center; background: var(--cor-fundo); padding: 24px; min-height: calc(100dvh - var(--altura-faixa-previa, 0px)); }
  .entrada { min-height: min(860px, calc(100dvh - 48px - var(--altura-faixa-previa, 0px))); width: min(640px, 100%); max-width: none; border-radius: 32px; overflow: hidden; box-shadow: 0 30px 60px -30px rgba(0, 0, 0, 0.5); border: 1px solid var(--cor-borda); }
  .entrada-painel { padding: 22px 32px 30px; border-radius: 0 0 32px 32px; }
  .entrada .orbe-entrada { width: min(56vw, 40vh, 400px); }
  .entrada-frase { font-size: 24px; }
  .atalhos { gap: 14px; }
  button.atalho { min-height: 104px; font-size: 14px; border-radius: 18px; }
  button.entrada-acessar { padding: calc(32px + 22px) 36px 22px; margin-top: -32px; font-size: 20px; }
}
/* Computador e tablet deitado: duas colunas dentro do mesmo painel, faixa Acessar na largura toda. */
@media (min-width: 1000px) and (min-aspect-ratio: 1/1) {
  .entrada { width: min(1080px, 100%); min-height: min(700px, calc(100dvh - 64px - var(--altura-faixa-previa, 0px))); }
  .entrada-painel { padding: 24px 48px 40px; }
  .entrada-corpo { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: center; gap: clamp(32px, 5vw, 72px); }
  .entrada .orbe-entrada { width: min(36vw, 52vh, 420px); justify-self: center; margin: 0; }
  .entrada-lado { flex: none; align-items: flex-start; gap: 28px; }
  .entrada-frase { text-align: left; font-size: clamp(26px, 2.4vw, 34px); line-height: 1.25; }
  .atalhos { grid-template-columns: repeat(2, minmax(0, 1fr)); max-width: 440px; margin-top: 0; }
  button.atalho { flex-direction: row; justify-content: flex-start; min-height: 72px; padding: 14px 18px; gap: 12px; font-size: 15px; text-align: left; }
  button.entrada-acessar { padding: calc(32px + 24px) 48px 24px; }
}
@media (max-width: 360px) { .atalhos { gap: 6px; } button.atalho { font-size: 11.5px; min-height: 80px; } }

/* A faixa Acessar começa por baixo da curva do painel e encosta no fim da tela: sem vão que pareça flutuar.
   Embaixo, só a área do sistema (barra de gestos); com botões de navegação ela é zero. */
/* Folha "Confirme que é você" */
.folha-acesso { align-items: center; text-align: center; gap: 14px; padding-top: 10px; }
.folha-acesso .alca { width: 40px; height: 4px; border-radius: 99px; background: var(--cor-borda); margin-bottom: 4px; }
.folha-acesso h2 { margin: 0; font-family: var(--fonte-display); font-size: 20px; }
.folha-acesso .subtitulo { margin: -6px 0 0; }
button.selo-bio { width: 72px; height: 72px; min-height: 0; padding: 0; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; background: color-mix(in srgb, var(--cor-interface) 20%, transparent); color: var(--cor-interface-link); border: 1px solid color-mix(in srgb, var(--cor-interface) 40%, transparent); }
button.selo-bio:hover:not(:disabled) { background: color-mix(in srgb, var(--cor-interface) 30%, transparent); }
button.selo-bio:disabled { opacity: 1; animation: pulso-bio 1.6s ease-in-out infinite; }
@keyframes pulso-bio { 50% { transform: scale(1.06); } }
@media (prefers-reduced-motion: reduce) { button.selo-bio:disabled { animation: none; } }
.folha-botoes { width: 100%; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.folha-acesso .formulario.entrar { max-width: none; }
.folha-acesso .links-ajuda { margin-top: -4px; }

/* ---- Anotação 111: primeiro acesso ---- */
.modo-escolher .orbe-entrada { width: min(64vw, 34vh, 280px) !important; }
.formulario.boas-vindas { text-align: center; gap: 12px; }
.formulario.boas-vindas h1 { font-size: 28px !important; margin-bottom: 6px; }
.formulario.boas-vindas .texto-cadastro { justify-content: center; margin-top: -4px; }
button.link.sublinhado { color: var(--cor-texto); text-decoration: underline; text-underline-offset: 4px; }
.rodape-acesso { grid-column: 1 / -1; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 8px 16px calc(18px + env(safe-area-inset-bottom, 0px)); }
button.instalar-discreto { background: transparent; color: var(--cor-texto); font-weight: 500; display: inline-flex; align-items: center; gap: 8px; min-height: 44px; }
button.instalar-discreto:hover:not(:disabled) { background: var(--cor-realce); }
.formulario h1{font-size:22px}.modo-escolher.tela-acesso{grid-template-columns:1fr;grid-template-rows:auto auto;align-content:center;min-height:100dvh}.modo-escolher .painel-hero{border:0;background:none;padding:24px 24px 0}.modo-escolher .orbe-entrada,.modo-criar .orbe-entrada{width:min(42vw,24vh,180px)}.modo-escolher .painel-form{padding-top:20px}.texto-cadastro{display:flex;align-items:center;gap:6px}.modo-criar .texto-cadastro{font-size:12px}
</style>
