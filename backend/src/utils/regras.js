// Regras de categorização (setor B, onda 5): "Padaria do José" -> Mercado.
// Uma regra casa por trecho do NOME (sem acento/maiúscula) e, opcionalmente, por faixa de VALOR e por CONTA.
// Quando mais de uma casa, vale a mais específica (com conta/valor, depois a de trecho mais longo).
const db = require('../db');
const dados = require('../dados');

const arredondar = (n) => Math.round((Number(n) || 0) * 100) / 100;
const normalizar = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

function regrasAtivas(usuarioId, tipo) {
  return db.prepare("SELECT * FROM regras_categorias WHERE usuario_id = ? AND ativa = 1 AND tipo = ? AND excluido_em IS NULL").all(usuarioId, tipo);
}

// contaId = conta do lançamento (null no cartão); cartaoId = cartão do lançamento (null na conta).
// Regra com conta só vale naquela conta; regra com cartão só vale naquele cartão; sem nenhum dos dois, vale para tudo.
function casa(regra, { descricao, valor, contaId, cartaoId }) {
  const nome = normalizar(descricao);
  const padrao = normalizar(regra.padrao);
  if (!padrao || !nome.includes(padrao)) return false;
  const v = Math.abs(Number(valor) || 0);
  if (regra.valor_min !== null && regra.valor_min !== undefined && v < regra.valor_min - 0.005) return false;
  if (regra.valor_max !== null && regra.valor_max !== undefined && v > regra.valor_max + 0.005) return false;
  if (regra.conta_id && contaId && String(regra.conta_id) !== String(contaId)) return false;
  if (regra.conta_id && !contaId) return false;
  if (regra.cartao_id && String(regra.cartao_id) !== String(cartaoId || '')) return false;
  return true;
}

const peso = (r) => (r.conta_id || r.cartao_id ? 1000 : 0) + (r.valor_min !== null || r.valor_max !== null ? 500 : 0) + normalizar(r.padrao).length;

// Devolve a regra vencedora (ou null) para uma transação.
function acharRegra(usuarioId, tipo, transacao) {
  const candidatas = regrasAtivas(usuarioId, tipo).filter((r) => casa(r, transacao));
  if (!candidatas.length) return null;
  return candidatas.sort((a, b) => peso(b) - peso(a))[0];
}

// Subcategoria e ícone que a regra grava junto com a categoria (anotação 48). Só preenche o que o lançamento
// ainda não tem: escolha do usuário nunca é sobrescrita.
// comIcone: false para compras de cartão (lancamentos_cartao não guarda ícone).
function extrasDaRegra(regraId, atual = {}, { comIcone = true } = {}) {
  if (!regraId) return {};
  const r = db.prepare('SELECT subcategoria, icone FROM regras_categorias WHERE id = ?').get(regraId);
  if (!r) return {};
  const extras = {};
  if (r.subcategoria && !atual.subcategoria) extras.subcategoria = r.subcategoria;
  if (comIcone && r.icone && !atual.icone) extras.icone = r.icone;
  return extras;
}

// Copia somente a regra que foi efetivamente aplicada. Editar/excluir depois não reescreve o passado.
function provenienciaRegra(regra) {
  const categoria = regra.categoria_id ? db.prepare('SELECT nome FROM categorias_orcamento WHERE id = ? AND usuario_id = ?').get(regra.categoria_id, regra.usuario_id) : null;
  const snapshot = {
    id: regra.id, padrao: regra.padrao, tipo: regra.tipo, destino: regra.destino || null,
    categoriaId: regra.categoria_id || null, categoriaNome: categoria?.nome || null,
    categoriaReceita: regra.categoria_receita || null, aplicadaEm: new Date().toISOString(),
  };
  return { classificacao_origem: 'regra', regra_id: regra.id, regra_snapshot: JSON.stringify(snapshot) };
}

function registrarUso(regra) {
  try { dados.atualizar('regras_categorias', regra.id, { aplicacoes: (regra.aplicacoes || 0) + 1 }); } catch { /* contador é só informativo */ }
}

// Transações antigas que a regra (existente ou a criar) mudaria de categoria.
// Fora: ignoradas/transferências/estornos. Já na categoria-alvo não conta.
function afetadas(usuarioId, regra) {
  const ehSaida = regra.tipo !== 'entrada';
  const linhas = [];
  const txs = db.prepare(
    `SELECT id, conta_id, descricao, valor, categoria_id, categoria_receita FROM transacoes
     WHERE usuario_id = ? AND excluido_em IS NULL AND ignorada = 0 AND tipo_mov IS NULL AND ${ehSaida ? 'valor < 0' : 'valor > 0'}`
  ).all(usuarioId);
  for (const t of txs) {
    if (regra.cartao_id) break; // regra de um cartão não mexe em lançamento de conta
    if (!casa(regra, { descricao: t.descricao, valor: t.valor, contaId: t.conta_id })) continue;
    if (ehSaida ? t.categoria_id === regra.categoria_id : (t.categoria_receita || null) === (regra.categoria_receita || null)) continue;
    linhas.push({ tabela: 'transacoes', ...t });
  }
  if (ehSaida) {
    // compras de cartão (cada parcela é uma linha com o mesmo nome)
    const lcs = db.prepare(
      "SELECT id, cartao_id, descricao, valor, categoria_id FROM lancamentos_cartao WHERE usuario_id = ? AND excluido_em IS NULL AND tipo_mov IS NULL"
    ).all(usuarioId);
    for (const l of lcs) {
      if (!casa(regra, { descricao: l.descricao, valor: l.valor, contaId: null, cartaoId: l.cartao_id })) continue; // regra com conta não vale para cartão
      if (l.categoria_id === regra.categoria_id) continue;
      linhas.push({ tabela: 'lancamentos_cartao', ...l });
    }
  }
  return linhas;
}

// Aplica a regra às transações antigas (ajusta o gasto das categorias). Devolve quantas mudaram.
function aplicarNasAntigas(usuarioId, regra) {
  const linhas = afetadas(usuarioId, regra);
  dados.transacao(() => {
    const procedencia = provenienciaRegra(regra);
    for (const l of linhas) {
      if (l.tabela === 'transacoes') {
        if (regra.tipo === 'entrada') {
          dados.atualizar('transacoes', l.id, { categoria_receita: regra.categoria_receita || null, categorizacao_automatica: 1, ...procedencia });
        } else {
          if (l.categoria_id) dados.somar('categorias_orcamento', l.categoria_id, 'gasto_atual', -Math.abs(l.valor));
          dados.somar('categorias_orcamento', regra.categoria_id, 'gasto_atual', Math.abs(l.valor));
          dados.atualizar('transacoes', l.id, { categoria_id: regra.categoria_id, categorizacao_automatica: 1, ...procedencia });
        }
      } else {
        dados.atualizar('lancamentos_cartao', l.id, { categoria_id: regra.categoria_id });
      }
    }
  });
  return linhas.length;
}

// Homologação 1.0, seção 15: regra de METAS E INVESTIMENTOS (tipo 'reserva') que casa com a linha do extrato.
// O sinal precisa combinar com o destino: guardar/aporte = saída da conta; resgatar/resgate_inv = entrada.
const SAI = new Set(['guardar', 'aporte']);
function acharRegraReserva(usuarioId, transacao) {
  const v = Number(transacao.valor) || 0;
  if (!v) return null;
  const candidatas = regrasAtivas(usuarioId, 'reserva').filter((r) => casa(r, transacao) && (SAI.has(r.destino) ? v < 0 : v > 0));
  if (!candidatas.length) return null;
  return candidatas.sort((a, b) => peso(b) - peso(a))[0];
}

// "Aplicar nas antigas" de uma regra de metas/investimentos: as transações comuns que casam saem dos totais e,
// se o destino é uma meta, viram Guardar/Resgatar nela (com o rendimento separado no resgate, como nas caixinhas).
function aplicarReservaNasAntigas(usuarioId, regra) {
  const sai = SAI.has(regra.destino);
  const txs = db.prepare(
    `SELECT * FROM transacoes WHERE usuario_id = ? AND excluido_em IS NULL AND ignorada = 0 AND tipo_mov IS NULL AND ${sai ? 'valor < 0' : 'valor > 0'} ORDER BY date(data), rowid`
  ).all(usuarioId).filter((t) => casa(regra, { descricao: t.descricao, valor: t.valor, contaId: t.conta_id }));
  if (!txs.length) return 0;
  const carteiraDb = require('./carteiraDb');
  let n = 0;
  dados.transacao(() => {
    for (const t of txs) {
      if (regra.meta_id) {
        const C = require('./caixinhas');
        const reserva = carteiraDb.buscarReserva(usuarioId);
        const meta = reserva && db.prepare('SELECT * FROM metas_reserva WHERE id = ? AND reserva_id = ? AND excluido_em IS NULL').get(regra.meta_id, reserva.id);
        try { if (meta) { C.vincularTransacao(usuarioId, reserva, t, meta, { sentido: regra.destino }); n++; continue; } } catch { /* cai para fora dos totais */ }
        carteiraDb.tirarDosTotais(t.id, 'reserva_pendente'); n++;
      } else {
        carteiraDb.tirarDosTotais(t.id, sai ? 'reserva_aporte' : 'reserva_resgate_inv'); n++;
      }
    }
  });
  return n;
}


// ---- Anotação 115: regras que já existem aplicadas ao que está em A revisar (Sem categoria) ----
const ehGeralNome = (n) => /^geral$/i.test(String(n || '').trim());
// Regra que resolveria um pendente (ou null). item: { origem: 'conta', descricao, valor, contaId } | { origem: 'cartao', descricao, valor, cartaoId }
function regraParaPendente(usuarioId, item) {
  const saida = item.origem === 'cartao' || Number(item.valor) < 0;
  const r = acharRegra(usuarioId, saida ? 'saida' : 'entrada', {
    descricao: item.descricao, valor: item.valor, contaId: item.origem === 'cartao' ? null : item.contaId, cartaoId: item.origem === 'cartao' ? item.cartaoId : null,
  });
  if (!r) return null;
  if (saida) {
    const cat = r.categoria_id && db.prepare('SELECT nome FROM categorias_orcamento WHERE id = ? AND usuario_id = ? AND excluido_em IS NULL').get(r.categoria_id, usuarioId);
    if (!cat || ehGeralNome(cat.nome)) return null;
    return { regra: r, categoriaNome: cat.nome };
  }
  if (!r.categoria_receita || ehGeralNome(r.categoria_receita)) return null;
  if (!db.prepare('SELECT 1 FROM categorias_receita WHERE usuario_id = ? AND nome = ? AND excluido_em IS NULL').get(usuarioId, r.categoria_receita)) return null;
  return { regra: r, categoriaNome: r.categoria_receita };
}

// Aplica as regras aos pendentes pedidos. Cada item é conferido de novo (ainda sem categoria ou na Geral, regra ainda casa).
// itens: [{ origem: 'conta', id } | { origem: 'cartao', cartaoId, compraId }]. Devolve quantos foram resolvidos.
function aplicarEmPendentes(usuarioId, itens) {
  const geral = db.prepare("SELECT id FROM categorias_orcamento WHERE usuario_id = ? AND LOWER(nome) = 'geral' AND excluido_em IS NULL").get(usuarioId);
  const gid = geral ? geral.id : null;
  let n = 0;
  dados.transacao(() => {
    for (const it of Array.isArray(itens) ? itens : []) {
      if (it && it.origem === 'conta') {
        const t = db.prepare('SELECT * FROM transacoes WHERE id = ? AND usuario_id = ? AND excluido_em IS NULL AND COALESCE(ignorada, 0) = 0 AND tipo_mov IS NULL').get(String(it.id), usuarioId);
        if (!t) continue;
        const saida = t.valor < 0;
        const pendente = saida ? !t.categoria_id || t.categoria_id === gid : !t.categoria_receita || ehGeralNome(t.categoria_receita);
        if (!pendente) continue;
        const achada = regraParaPendente(usuarioId, { origem: 'conta', descricao: t.descricao, valor: t.valor, contaId: t.conta_id });
        if (!achada) continue;
        const r = achada.regra;
        const campos = { ...provenienciaRegra(r), categorizacao_automatica: 1, ...extrasDaRegra(r.id, t) };
        if (saida) {
          if (t.categoria_id) dados.somar('categorias_orcamento', t.categoria_id, 'gasto_atual', -Math.abs(t.valor));
          dados.somar('categorias_orcamento', r.categoria_id, 'gasto_atual', Math.abs(t.valor));
          campos.categoria_id = r.categoria_id;
        } else campos.categoria_receita = r.categoria_receita;
        dados.atualizar('transacoes', t.id, campos);
        registrarUso(r); n++;
      } else if (it && it.origem === 'cartao') {
        const linhas = db.prepare('SELECT * FROM lancamentos_cartao WHERE cartao_id = ? AND compra_id = ? AND usuario_id = ? AND excluido_em IS NULL AND tipo_mov IS NULL AND valor > 0')
          .all(String(it.cartaoId), String(it.compraId), usuarioId);
        if (!linhas.length || linhas.some((l) => l.categoria_id && l.categoria_id !== gid)) continue;
        const achada = regraParaPendente(usuarioId, { origem: 'cartao', descricao: linhas[0].descricao, valor: linhas.reduce((s, l) => s + l.valor, 0), cartaoId: linhas[0].cartao_id });
        if (!achada) continue;
        const r = achada.regra;
        linhas.forEach((l) => dados.atualizar('lancamentos_cartao', l.id, { categoria_id: r.categoria_id, ...extrasDaRegra(r.id, l, { comIcone: false }) }));
        registrarUso(r); n++;
      }
    }
  });
  return n;
}

module.exports = { regraParaPendente, aplicarEmPendentes, extrasDaRegra, provenienciaRegra, normalizar, acharRegra, acharRegraReserva, aplicarReservaNasAntigas, casa, afetadas, aplicarNasAntigas, registrarUso, arredondar };
