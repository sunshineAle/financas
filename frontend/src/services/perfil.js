// Dados de perfil guardados NESTE aparelho (o backend ainda não tem rota para editar nome/e-mail nem foto):
// nome e e-mail de exibição, foto (miniatura em JPEG), figurinha e cor do avatar. Vão no backup (services/backup.js). Tudo em localStorage, com try/catch.
import { reactive, watch } from 'vue';
import { Cat, Dog, Bird, Rabbit, Fish, Turtle, Squirrel, Snail, Leaf, Flower2, Sun, Moon, Mountain, Rocket, Coffee, Music, Palette, Gamepad2, Crown, Gem } from 'lucide-vue-next';

const CHAVE = 'sf:perfil';

// Cores do avatar: degradês feitos só com tokens do tema.
export const CORES_AVATAR = [
  { id: 'azul', rotulo: 'Azul', de: 'var(--cor-primaria)', ate: 'var(--cor-violeta)' },
  { id: 'esmeralda', rotulo: 'Esmeralda', de: 'var(--cor-investimento)', ate: 'var(--cor-entrada)' },
  { id: 'violeta', rotulo: 'Violeta', de: 'var(--cor-meta)', ate: 'var(--cor-primaria)' },
  { id: 'carmim', rotulo: 'Carmim', de: 'var(--cor-saida)', ate: 'var(--cor-alerta)' },
];

// Figurinhas: alternativa à foto para quem não quer usar foto (desenho branco sobre o degradê da cor escolhida).
export const FIGURINHAS = [
  { id: 'gato', rotulo: 'Gato', icone: Cat }, { id: 'cachorro', rotulo: 'Cachorro', icone: Dog },
  { id: 'passaro', rotulo: 'Pássaro', icone: Bird }, { id: 'coelho', rotulo: 'Coelho', icone: Rabbit },
  { id: 'peixe', rotulo: 'Peixe', icone: Fish }, { id: 'tartaruga', rotulo: 'Tartaruga', icone: Turtle },
  { id: 'esquilo', rotulo: 'Esquilo', icone: Squirrel }, { id: 'caracol', rotulo: 'Caracol', icone: Snail },
  { id: 'folha', rotulo: 'Folha', icone: Leaf }, { id: 'flor', rotulo: 'Flor', icone: Flower2 },
  { id: 'sol', rotulo: 'Sol', icone: Sun }, { id: 'lua', rotulo: 'Lua', icone: Moon },
  { id: 'montanha', rotulo: 'Montanha', icone: Mountain }, { id: 'foguete', rotulo: 'Foguete', icone: Rocket },
  { id: 'cafe', rotulo: 'Café', icone: Coffee }, { id: 'musica', rotulo: 'Música', icone: Music },
  { id: 'arte', rotulo: 'Arte', icone: Palette }, { id: 'jogo', rotulo: 'Jogo', icone: Gamepad2 },
  { id: 'coroa', rotulo: 'Coroa', icone: Crown }, { id: 'joia', rotulo: 'Joia', icone: Gem },
];
export const figurinhaDe = (id) => FIGURINHAS.find((f) => f.id === id) || null;

function ler() {
  try { return JSON.parse(localStorage.getItem(CHAVE) || '{}') || {}; } catch { return {}; }
}
const inicial = ler();
export const perfil = reactive({
  nome: inicial.nome || '',
  email: inicial.email || '',
  foto: inicial.foto || '',
  cor: inicial.cor || 'azul',
  figurinha: inicial.figurinha || '',
});
watch(perfil, () => {
  try { localStorage.setItem(CHAVE, JSON.stringify({ nome: perfil.nome, email: perfil.email, foto: perfil.foto, cor: perfil.cor, figurinha: perfil.figurinha })); } catch { /* sem armazenamento */ }
}, { deep: true });

export const nomeExibido = (usuario) => perfil.nome || (usuario && (usuario.nome || usuario.email)) || '';
export const gradienteAvatar = (id) => {
  const c = CORES_AVATAR.find((x) => x.id === id) || CORES_AVATAR[0];
  return `linear-gradient(135deg, ${c.de}, ${c.ate})`;
};

// Lê a imagem escolhida e reduz para um quadrado de 256 px (cabe folgado no localStorage).
export function fotoDeArquivo(arquivo) {
  return new Promise((resolve, reject) => {
    if (!arquivo || !/^image\//.test(arquivo.type)) { reject(new Error('Escolha um arquivo de imagem.')); return; }
    const leitor = new FileReader();
    leitor.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    leitor.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Imagem inválida.'));
      img.onload = () => {
        const lado = Math.min(img.width, img.height);
        const c = document.createElement('canvas');
        c.width = c.height = 256;
        c.getContext('2d').drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, 256, 256);
        resolve(c.toDataURL('image/jpeg', 0.85));
      };
      img.src = leitor.result;
    };
    leitor.readAsDataURL(arquivo);
  });
}

export const inicialDe = (usuario) => ((nomeExibido(usuario) || 'A').trim()[0] || 'A').toUpperCase();

// Último backup baixado NESTE aparelho (o servidor ainda não informa isso): só data, guardada em localStorage.
const CHAVE_BACKUP = 'sf:ultimo-backup';
export function ultimoBackup() {
  try { return localStorage.getItem(CHAVE_BACKUP) || ''; } catch { return ''; }
}
export function registrarBackup() {
  const agora = new Date().toISOString();
  try { localStorage.setItem(CHAVE_BACKUP, agora); } catch { /* sem armazenamento */ }
  return agora;
}

// Troca de senha (único dado de conta que o backend aceita editar: PUT /api/auth/senha). Lança Error com a mensagem.
export async function trocarSenha(senhaAtual, novaSenha) {
  const r = await fetch('/api/auth/senha', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ senhaAtual, novaSenha }),
  });
  let dados = {};
  try { dados = await r.json(); } catch { /* sem corpo */ }
  if (!r.ok) throw new Error(dados.erro || 'Não foi possível trocar a senha.');
  return dados;
}
