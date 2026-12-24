// Prévia (24/12): menu do tablet e do PC em duas formas, para o dono comparar. 'flutuante' = barra solta embaixo; 'lateral' = o de hoje.
// O app oficial continua no lateral; a barra só liga por padrão na demonstração.
import { ref, computed } from 'vue';
import { ehCelular } from './layout.js';

const CHAVE = 'sf:estilo-menu';
export const emDemonstracao = !!import.meta.env.VITE_DEMO;
const lerSalvo = () => { try { return localStorage.getItem(CHAVE); } catch { return null; } };
export const estiloMenu = ref(emDemonstracao && lerSalvo() !== 'lateral' ? 'flutuante' : 'lateral');
export const menuFlutuante = computed(() => !ehCelular.value && estiloMenu.value === 'flutuante');
export function definirEstiloMenu(v) {
  estiloMenu.value = v;
  try { localStorage.setItem(CHAVE, v); } catch { /* sem armazenamento: vale só nesta sessão */ }
}
