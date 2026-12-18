// Sugestão de restaurar quando há um backup mais recente de OUTRO aparelho no Google Drive (anotação 116).
// O app continua offline e sem sincronização: só olha a lista de cópias na nuvem (nome e data, sem baixar nada)
// e PERGUNTA. Quem decide e confirma com a senha é a pessoa, na tela de restaurar de sempre.
//
// Quando confere:
// - ao abrir o app e ao voltar para ele (depois de 10 min), com internet e com o Google Drive vinculado;
// - se a sessão do Google deste uso do app ainda vale, confere em silêncio;
// - se não vale, o Google exige um toque (janela de login não abre sozinha): aparece o aviso "Conferir", no máximo
//   uma vez a cada 20 h, e "Não perguntar mais" desliga (religa em Dados e backup).
import { reactive } from 'vue';
import { configBackup, salvarConfig } from './backup.js';
import { PROVEDORES, estadoNuvem, listarNuvem, conectarNuvem } from './nuvem/index.js';
import { idsDesteAparelho, ultimoRestaurado } from './nuvem/conhecidos.js';
import { avisar } from './avisos.js';
import { confirmar } from './confirmar.js';

const PROVEDOR = 'google';
const FOLGA = 2 * 60 * 1000; // diferença mínima para um backup contar como "mais recente"
const INTERVALO_PERGUNTA = 20 * 60 * 60 * 1000;
const PERGUNTOU = 'sf:nuvem:perguntou-em';
const DISPENSADO = 'sf:nuvem:dispensado'; // id da cópia que a pessoa já recusou (não oferece de novo)

// A tela Dados e backup lê isto ao montar e abre a cópia direto na janela de restaurar.
export const sugestaoNuvem = reactive({ provedor: null, item: null });

const ler = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const gravar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } };
const ms = (iso) => (iso ? Date.parse(iso) || 0 : 0);

export const sugestaoLigada = () => configBackup.sugerirNuvem !== false;
export function ligarSugestao(ligar) { configBackup.sugerirNuvem = !!ligar; salvarConfig(); }

// Momento a partir do qual um backup da nuvem é "novo" para este aparelho.
function referencia() {
  const r = ultimoRestaurado();
  return Math.max(ms(configBackup.ultimo), r ? Number(r.data) || 0 : 0);
}
// Este aparelho mudou algo depois do último backup ou da última restauração? (marca gravada a cada salvamento do banco)
function mudouAqui() {
  const r = ultimoRestaurado();
  const base = Math.max(ms(configBackup.ultimo), r ? ms(r.em) : 0);
  return base > 0 && ms(ler('sf:banco:marca')) > base + FOLGA;
}

// Cópia mais recente na nuvem que não saiu deste aparelho e é mais nova que o último backup/restauração daqui.
export async function procurarMaisNovo() {
  const itens = await listarNuvem(PROVEDOR);
  const meus = new Set(idsDesteAparelho());
  const ref = referencia();
  const novo = itens.find((i) => i && i.data && !meus.has(String(i.id)) && i.data > ref + FOLGA);
  return novo || null;
}

const fmt = (t) => {
  const d = new Date(t);
  const hoje = new Date();
  const ontem = new Date(Date.now() - 864e5);
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === hoje.toDateString()) return `hoje às ${hora}`;
  if (d.toDateString() === ontem.toDateString()) return `ontem às ${hora}`;
  return `${d.toLocaleDateString('pt-BR')} às ${hora}`;
};

async function oferecer(item, irParaRestaurar) {
  const texto = `Há um backup de ${fmt(item.data)} no Google Drive, feito em outro aparelho. Restaurar deixa este aparelho igual a ele.`
    + (mudouAqui() ? ' Atenção: este aparelho também tem mudanças depois do último backup. Para não perdê-las, escolha "Mesclar" na próxima tela.' : '');
  const sim = await confirmar({ titulo: 'Backup mais recente encontrado', texto, acao: 'Ver e restaurar', cancelar: 'Agora não', perigo: false });
  if (!sim) { gravar(DISPENSADO, String(item.id)); return; }
  sugestaoNuvem.provedor = PROVEDOR;
  sugestaoNuvem.item = item;
  irParaRestaurar();
}

let rodando = false;
// `manual`: veio de um toque (pode abrir a janela do Google). Devolve o item encontrado ou null.
export async function conferir({ manual = false, irParaRestaurar } = {}) {
  if (rodando) return null;
  rodando = true;
  try {
    const p = PROVEDORES[PROVEDOR];
    if (manual && !p.temToken()) await conectarNuvem(PROVEDOR);
    const item = await procurarMaisNovo();
    if (!item) { if (manual) avisar('Este aparelho já está com o backup mais recente.', { tipo: 'ok' }); return null; }
    if (!manual && ler(DISPENSADO) === String(item.id)) return null;
    await oferecer(item, irParaRestaurar);
    return item;
  } catch (e) {
    if (manual && e?.codigo !== 'cancelado') avisar(e?.message || 'Não foi possível conferir o Google Drive agora.', { tipo: 'alerta' });
    return null;
  } finally { rodando = false; }
}

// Chamado ao abrir o app e ao voltar para ele.
export async function conferirAoAbrir() {
  const p = PROVEDORES[PROVEDOR];
  if (!sugestaoLigada() || !p || !p.configurado() || !estadoNuvem[PROVEDOR].conectado) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (location.hash.includes('/login') || document.querySelector('.tela-acesso')) return;
  const { default: router } = await import('../router.js');
  const irParaRestaurar = () => router.push('/mais/dados-backup');
  if (p.temToken()) { await conferir({ irParaRestaurar }); return; }
  // Sem sessão do Google ativa: pedir um toque, no máximo uma vez a cada 20 h.
  if (Date.now() - ms(ler(PERGUNTOU)) < INTERVALO_PERGUNTA) return;
  gravar(PERGUNTOU, new Date().toISOString());
  avisar('Conferir se há backup mais recente de outro aparelho no Google Drive?', {
    grupo: 'backup-mais-novo', duracao: 15000,
    acoes: [
      { rotulo: 'Conferir', primaria: true, acao: () => conferir({ manual: true, irParaRestaurar }) },
      { rotulo: 'Não perguntar mais', acao: () => { ligarSugestao(false); avisar('Tudo bem. Dá para religar em Dados e backup.', { tipo: 'ok' }); } },
    ],
  });
}
