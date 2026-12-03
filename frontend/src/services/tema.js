// Tema (claro / escuro / automático) e "reduzir movimento". Guarda a escolha no aparelho e
// grava data-theme="light|dark" no <html>. No automático, acompanha o tema do aparelho.
import { ref } from 'vue';

const CHAVE_TEMA = 'sf:tema';
const CHAVE_MOVIMENTO = 'sf:movimento';

function ler(chave, padrao) {
  try { return localStorage.getItem(chave) || padrao; } catch { return padrao; }
}
function gravar(chave, valor) {
  try { localStorage.setItem(chave, valor); } catch { /* sem armazenamento: vale só nesta sessão */ }
}

export const modoTema = ref(ler(CHAVE_TEMA, 'auto')); // auto | claro | escuro
export const movimento = ref(ler(CHAVE_MOVIMENTO, 'auto')); // auto (segue o aparelho) | normal | reduzido
// Anotação 111: paleta de cores separada do claro/escuro. "padrao" = cores atuais (sem atributo no <html>).
// As três opções seguem os tons da esfera da marca: violeta (início), azul profundo (meio) e petróleo (fim).
const CHAVE_PALETA = 'sf:paleta';
export const PALETAS = [
  { id: 'padrao', rotulo: 'Padrão', amostra: ['#1F1F1D', '#4A5BDB'] },
  { id: 'violeta', rotulo: 'Violeta', amostra: ['#29124D', '#8B3FF0'] },
  { id: 'caldeirao', rotulo: 'Caldeirão', amostra: ['#102225', '#1597A8'] },
  { id: 'sereno', rotulo: 'Sereno', amostra: ['#171F35', '#416ADA'] },
];
export const paleta = ref(ler(CHAVE_PALETA, 'padrao'));

const consultaClaro = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;

export function aplicarTema() {
  const efetivo = modoTema.value === 'auto' ? (consultaClaro && consultaClaro.matches ? 'light' : 'dark') : (modoTema.value === 'claro' ? 'light' : 'dark');
  const raiz = document.documentElement;
  raiz.setAttribute('data-theme', efetivo);
  const p = PALETAS.some((x) => x.id === paleta.value) ? paleta.value : 'padrao';
  if (p === 'padrao') raiz.removeAttribute('data-paleta'); else raiz.setAttribute('data-paleta', p);
  if (movimento.value === 'reduzido') raiz.setAttribute('data-reduzir-movimento', '1');
  else if (movimento.value === 'normal') raiz.setAttribute('data-reduzir-movimento', '0');
  else raiz.removeAttribute('data-reduzir-movimento');
}

export function definirTema(modo) {
  modoTema.value = modo;
  gravar(CHAVE_TEMA, modo);
  aplicarTema();
}

export function definirPaleta(id) {
  paleta.value = id;
  gravar(CHAVE_PALETA, id);
  aplicarTema();
}

export function definirMovimento(modo) {
  movimento.value = modo;
  gravar(CHAVE_MOVIMENTO, modo);
  aplicarTema();
}

export function iniciarTema() {
  aplicarTema();
  if (consultaClaro) consultaClaro.addEventListener('change', () => { if (modoTema.value === 'auto') aplicarTema(); });
}
