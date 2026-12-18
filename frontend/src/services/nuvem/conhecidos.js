// Quais cópias da nuvem este aparelho já conhece (anotação 116): as que ele mesmo enviou e a última que restaurou.
// Serve para a sugestão "há um backup mais recente de outro aparelho" não oferecer a cópia que saiu daqui.
// Só ids de arquivo e datas, em localStorage; nada de conteúdo, token ou conta.
const MEUS = 'sf:nuvem:meus';
const RESTAURADO = 'sf:nuvem:restaurado';
const MAX = 40;

const ler = (k, padrao) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? padrao; } catch { return padrao; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ } };

export const idsDesteAparelho = () => { const v = ler(MEUS, []); return Array.isArray(v) ? v.map(String) : []; };
export function registrarEnviado(id) {
  if (!id) return;
  gravar(MEUS, [String(id), ...idsDesteAparelho().filter((x) => x !== String(id))].slice(0, MAX));
}
// { id, data (ms do arquivo na nuvem), em (ISO de quando restaurou) } ou null
export const ultimoRestaurado = () => { const v = ler(RESTAURADO, null); return v && typeof v === 'object' ? v : null; };
export function registrarRestaurado(item) {
  if (!item || !item.id) return;
  gravar(RESTAURADO, { id: String(item.id), data: Number(item.data) || 0, em: new Date().toISOString() });
  registrarEnviado(item.id); // a cópia restaurada também passa a ser "conhecida"
}
