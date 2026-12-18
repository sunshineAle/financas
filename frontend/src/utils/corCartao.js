// Cor fiel ao cartão físico (anotação 116): muitos cartões não têm a cor da marca do banco (ex.: Santander Elite
// Visa Signature é grafite, não vermelho; Nubank Ultravioleta é quase preto). Reconhece a LINHA do cartão pelo nome
// e devolve a cor do plástico; quando não reconhece a linha, usa a cor do nível (Black/Infinite/Signature = grafite,
// Platinum = prata, Gold = dourado). Sem nada reconhecido, devolve null e vale a cor do banco.
//   corDoProduto('Elite Cashback Visa Signature') -> { cor: '#3a3d44', banco: 'santander' }
// `banco` (slug do catálogo) serve para mostrar o logo quando o nome do cartão não cita o banco.

const sem = (t) => ` ${String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;

const GRAFITE = '#34373e';
const PRETO = '#1d1e22';
const PRATA = '#8b929c';
const DOURADO = '#b08a3e';

// Linhas conhecidas: [expressão sobre o nome normalizado, cor do plástico, slug do banco no catálogo (opcional)]
// A primeira que casar vale. Cores aproximadas a partir das fotos oficiais dos cartões.
const LINHAS = [
  // Santander
  [/ santander elite |(?<! world) elite (cashback|visa|mastercard|platinum|signature|black) /, GRAFITE, 'santander'],
  [/ santander unique | unique (visa|mastercard|infinite|black) /, PRETO, 'santander'],
  [/ santander (infinite|black) /, PRETO, 'santander'],
  [/ santander (sx|free|1 2 3|123) /, '#cc0000', 'santander'],
  // Nubank: o roxo é a marca em todos os níveis, menos o Ultravioleta
  [/ (nubank |nu )?ultravioleta /, '#2a1d38', 'nubank'],
  [/ (nubank|nu) /, '#820ad1', 'nubank'],
  // Inter
  [/ inter (black|win) /, PRETO, 'inter'],
  [/ inter (gold) /, DOURADO, 'inter'],
  [/ inter (platinum) /, PRATA, 'inter'],
  // Itaú
  [/ (itau )?personnalite /, '#22252c', 'itau'],
  [/ (itau )?the one /, PRETO, 'itau'],
  [/ (latam pass|azul) (itau )?(infinite|black) /, '#1c2a4a'],
  // C6
  [/ c6 carbon | carbon /, PRETO, 'c6-bank'],
  [/ c6 /, '#2b2c30', 'c6-bank'],
  // Bradesco
  [/ aeternum /, PRETO, 'bradesco'],
  // Banco do Brasil
  [/ (ourocard )?(nanquim|altus) /, PRETO, 'banco-do-brasil'],
  // XP / BTG
  [/ xp (visa )?infinite | xp one /, PRETO, 'xp'],
  [/ btg (black|pactual black) /, PRETO, 'btg-pactual'],
  // Lojas
  [/ americanas /, '#e60014', 'americanas'],
];

// Nível do cartão (quando a linha não foi reconhecida)
const NIVEIS = [
  [/ (black|infinite|signature|world elite|nanquim|unique|private) /, GRAFITE],
  [/ (platinum|platina) /, PRATA],
  [/ (gold|ouro) /, DOURADO],
];

export function corDoProduto(nome) {
  const n = sem(nome);
  if (n.trim() === '') return null;
  for (const [re, cor, banco] of LINHAS) if (re.test(n)) return { cor, banco: banco || null };
  for (const [re, cor] of NIVEIS) if (re.test(n)) return { cor, banco: null };
  return null;
}
