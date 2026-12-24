// Estrutura do menu: UM arquivo só. O rodapé do celular e o menu lateral do PC/web leem daqui,
// então reorganizar (mover uma tela de grupo, trocar nome ou ícone) não mexe em nenhuma tela.
//
// Cada grupo vira um botão do rodapé (Início · Contas · Transações · Cartões · Mais).
// Tocar num grupo inativo abre a última tela usada dele; tocar no grupo já ativo abre o submenu radial
// com as telas (se tiver mais de uma). No "Mais", tocar no ativo volta à tela inicial dele (/mais).
// `centro` = botão central do rodapé; `acoes` = opções de lançamento do botão central (+ ou segurar).
import {
  House, Landmark, ArrowLeftRight, CreditCard, ReceiptText, Target, Ellipsis,
  ChartColumn, Tags, ArrowDownLeft, ArrowUpRight, ArrowRightLeft, Heart, FileUp, CalendarClock, Repeat, WandSparkles,
} from 'lucide-vue-next';

// Versão 1.0 (modelo unificado): rodapé Início · Patrimônio · [Transações +] · Compromissos · Mais, sem submenu radial.
// Contas e Objetivos "moram" em Patrimônio; Cartões e Dívidas em Compromissos; Categorias em Transações (EXTRAS abaixo).
export const GRUPOS = [
  { id: 'inicio', rotulo: 'Início', icone: House, itens: [{ rota: '/', rotulo: 'Início', icone: House }] },
  { id: 'patrimonio', rotulo: 'Patrimônio', icone: Landmark, itens: [{ rota: '/patrimonio', rotulo: 'Patrimônio', icone: Landmark }] },
  { id: 'transacoes', rotulo: 'Transações', icone: ArrowLeftRight, centro: true, itens: [{ rota: '/transacoes', rotulo: 'Transações', icone: ArrowLeftRight }] },
  { id: 'compromissos', rotulo: 'Compromissos', icone: CreditCard, itens: [{ rota: '/compromissos', rotulo: 'Compromissos', rotuloCurto: 'Compromissos', icone: CreditCard }] },
  {
    id: 'mais', rotulo: 'Mais', icone: Ellipsis,
    // No celular o botão "Mais" abre a tela /mais (lista de configurações), que lista tudo isto; no PC/web são itens do menu lateral.
    rotaCelular: '/mais',
    itens: [
      { rota: '/relatorios', rotulo: 'Relatórios', icone: ChartColumn },
      { rota: '/custos-fixos', rotulo: 'Custo de vida', icone: CalendarClock },
      { rota: '/importar', rotulo: 'Importar extrato', rotuloCurto: 'Importar', icone: FileUp },
      { rota: '/apoie', rotulo: 'Apoie o desenvolvedor', rotuloCurto: 'Apoie', icone: Heart },
    ],
  },
];

// Barra flutuante do tablet e do PC: a mesma barra do celular, com Categorias e Relatórios como itens próprios
// (Transações continua no centro, com o "+").
const grupo = (id) => GRUPOS.find((g) => g.id === id);
export const GRUPOS_FLUTUANTE = [
  grupo('inicio'), grupo('patrimonio'),
  { id: 'categorias', rotulo: 'Categorias', icone: Tags, itens: [{ rota: '/orcamento', rotulo: 'Categorias', icone: Tags }] },
  grupo('transacoes'), grupo('compromissos'),
  { id: 'relatorios', rotulo: 'Relatórios', icone: ChartColumn, itens: [{ rota: '/relatorios', rotulo: 'Relatórios', icone: ChartColumn }] },
  grupo('mais'),
];

// Opções do "+" / segurar Transações. A rota já é tratada por Transacoes.vue (?novo=entrada|saida|transferencia).
// "+" em dois níveis (homologação 1.0, seção 12): 1º toque = Transação · Criar recorrência · Regra de transação;
// "Transação" abre Entrada · Saída · Transferência.
export const ACOES_MAIS = [
  { id: 'transacao', rotulo: 'Transação', icone: ArrowRightLeft },
  { id: 'recorrencia', rotulo: 'Criar recorrência', icone: Repeat },
  { id: 'regra', rotulo: 'Regra de transação', icone: WandSparkles },
];
export const ACOES_LANCAR = [
  { id: 'entrada', rotulo: 'Entrada', icone: ArrowDownLeft, rota: '/transacoes?novo=entrada', tom: 'entrada' },
  { id: 'saida', rotulo: 'Saída', icone: ArrowUpRight, rota: '/transacoes?novo=saida', tom: 'saida' },
  { id: 'transferencia', rotulo: 'Transferência', icone: ArrowRightLeft, rota: '/transacoes?novo=transferencia' },
];

// Rotas que "pertencem" a um grupo mesmo não sendo itens dele (ex.: o extrato abre sobre Cartões).
const EXTRAS = { contas: 'patrimonio', objetivos: 'patrimonio', cartoes: 'compromissos', dividas: 'compromissos', 'cartao-extrato': 'compromissos', orcamento: 'transacoes', revisar: 'transacoes', mais: 'mais', regras: 'mais', manual: 'mais' };

export function grupoDaRota(rota) {
  if (rota.name && EXTRAS[rota.name]) return EXTRAS[rota.name];
  if (rota.name === 'mais-secao') return 'mais'; // /mais/<seção> (Perfil e configurações)
  for (const g of GRUPOS) {
    for (const i of g.itens) {
      if (i.rota === '/' ? rota.path === '/' : rota.path === i.rota || rota.path.startsWith(i.rota + '/')) return g.id;
    }
  }
  return null;
}

export function grupoFlutuanteDaRota(rota) {
  if (rota.name === 'orcamento') return 'categorias';
  if (rota.name === 'relatorios') return 'relatorios';
  return grupoDaRota(rota);
}

// Telas internas do "Mais" (todas menos a inicial /mais): ganham o botão Voltar no celular.
export function ehTelaInternaDoMais(rota) {
  return grupoDaRota(rota) === 'mais' && rota.path !== '/mais';
}

// Grupo com submenu (mais de uma tela e sem tela própria de lista): ganha o sinal discreto no rodapé.
export const temSubmenu = (g) => g.itens.length > 1 && !g.rotaCelular;

// Item do grupo que corresponde à rota atual (o rodapé mostra o ícone/nome DELE no botão do grupo).
export function itemDaRota(g, rota) {
  return g.itens.find((i) => (i.rota === '/' ? rota.path === '/' : rota.path === i.rota || rota.path.startsWith(i.rota + '/')))
    || g.itens[0];
}

// (Antigo) telas com TopoApp. Desde a anotação 63 TODAS as telas têm o mesmo topo; mantido só por compatibilidade.
export const ROTAS_COM_TOPO = ['dashboard', 'contas', 'objetivos', 'transacoes', 'cartoes', 'dividas'];

// Menu lateral do PC/web (anotação 62), nesta ordem. "A revisar" não fica aqui: abre em pop-up pelos atalhos do Início, Transações e Metas.
export const MENU_LATERAL = [
  // Versão 1.0 (homologação seção 20): Início · Patrimônio · Transações · Compromissos · Categorias · Relatórios.
  // O resto (Custo de vida, Regras, Dados e backup…) fica no painel da foto.
  { rota: '/', rotulo: 'Início', icone: House },
  { rota: '/patrimonio', rotulo: 'Patrimônio', dica: 'Contas, Metas e Investimentos', icone: Landmark },
  { rota: '/transacoes', rotulo: 'Transações', icone: ArrowLeftRight },
  { rota: '/compromissos', rotulo: 'Compromissos', dica: 'Cartões, crediários e dívidas', icone: CreditCard },
  { rota: '/orcamento', rotulo: 'Categorias', icone: Tags },
  { rota: '/relatorios', rotulo: 'Relatórios', icone: ChartColumn },
];

// Para onde a seta "Voltar" do topo leva (null = sem seta; no lugar dela fica o logo "D").
// Celular: todas as telas internas do "Mais" e o extrato do cartão. PC: Perfil/configurações, Manual e o extrato do cartão.
export function voltarDaRota(rota, celular) {
  if (rota.name === 'cartao-extrato') return '/cartoes';
  if (['contas', 'objetivos'].includes(rota.name)) return '/patrimonio';
  if (['cartoes', 'dividas'].includes(rota.name)) return '/compromissos';
  if (rota.name === 'orcamento') return '/transacoes';
  if (celular) return ehTelaInternaDoMais(rota) ? '/mais' : null;
  return rota.name === 'mais-secao' || rota.name === 'manual' ? '/mais' : null;
}
