// Anotação 115 (etapa 1): regras na compra manual de cartão, regra de um cartão, subcategoria/ícone da regra
// e "Aplicar minhas regras" em A revisar.
const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'dagda-115-'));
process.env.DATA_DIR = pasta;
const db = require('../src/db');
const dados = require('../src/dados');
const R = require('../src/utils/regras');
const { categorizarDetalhado } = require('../src/utils/categorizacao');
const { confirmar } = require('../src/importacao/confirmar');

let u, conta, cartao, outroCartao, transporte, mercado, geral;
beforeEach(() => {
  for (const t of require('../src/dados/esquema').ORDEM.slice().reverse()) db.exec(`DELETE FROM ${t}`);
  u = dados.inserir('usuarios', { nome: 'Teste', email: 'teste@local', senha_hash: 'x' });
  conta = dados.inserir('contas', { usuario_id: u.id, nome: 'Inter', origem: 'manual', saldo: 1000 });
  cartao = dados.inserir('cartoes', { usuario_id: u.id, nome: 'Nubank', origem: 'manual', limite: 5000, dia_fechamento: 1, dia_vencimento: 8 });
  outroCartao = dados.inserir('cartoes', { usuario_id: u.id, nome: 'Inter Cartão', origem: 'manual', limite: 5000, dia_fechamento: 1, dia_vencimento: 8 });
  transporte = dados.inserir('categorias_orcamento', { usuario_id: u.id, nome: 'Transporte', teto_mensal: 0 });
  mercado = dados.inserir('categorias_orcamento', { usuario_id: u.id, nome: 'Mercado', teto_mensal: 0 });
  geral = dados.inserir('categorias_orcamento', { usuario_id: u.id, nome: 'Geral', teto_mensal: 0 });
});
after(() => { db.close(); fs.rmSync(pasta, { recursive: true, force: true }); });

const regra = (extra) => dados.inserir('regras_categorias', { usuario_id: u.id, tipo: 'saida', padrao: 'UBER', categoria_id: transporte.id, ativa: 1, ...extra });
const cats = () => db.prepare('SELECT id, nome FROM categorias_orcamento WHERE usuario_id = ?').all(u.id);

test('regra sem conta vale para cartão e traz a subcategoria', () => {
  regra({ subcategoria: 'Aplicativo' });
  const r = categorizarDetalhado('UBER *TRIP 1234', cats(), { usuarioId: u.id, valor: -20, contaId: null, cartaoId: cartao.id });
  assert.equal(r.categoriaId, transporte.id);
  assert.equal(r.subcategoria, 'Aplicativo');
});

test('regra de um cartão só vale naquele cartão, nunca em conta', () => {
  regra({ cartao_id: cartao.id });
  const ctx = (extra) => ({ descricao: 'UBER TRIP', valor: 20, ...extra });
  assert.ok(R.acharRegra(u.id, 'saida', ctx({ cartaoId: cartao.id })));
  assert.equal(R.acharRegra(u.id, 'saida', ctx({ cartaoId: outroCartao.id })), null);
  assert.equal(R.acharRegra(u.id, 'saida', ctx({ contaId: conta.id })), null);
});

test('regra de uma conta continua sem valer para cartão', () => {
  regra({ conta_id: conta.id });
  assert.equal(R.acharRegra(u.id, 'saida', { descricao: 'UBER', valor: 20, cartaoId: cartao.id }), null);
  assert.ok(R.acharRegra(u.id, 'saida', { descricao: 'UBER', valor: 20, contaId: conta.id }));
});

test('importação de extrato grava subcategoria e ícone da regra', () => {
  regra({ subcategoria: 'Aplicativo', icone: 'cat-saida-transporte' });
  confirmar(u.id, { destino: { tipo: 'conta', id: conta.id }, formato: 'csv', periodo: { inicio: '2026-11-01', fim: '2026-11-30' },
    linhas: [{ idx: 0, data: '2026-11-10', descricao: 'UBER TRIP', valor: -25, status: 'nova', acao: 'importar', categoriaId: transporte.id, categoriaAuto: true }] });
  const t = db.prepare('SELECT * FROM transacoes WHERE descricao = ?').get('UBER TRIP');
  assert.equal(t.categoria_id, transporte.id);
  assert.equal(t.subcategoria, 'Aplicativo');
  assert.equal(t.icone, 'cat-saida-transporte');
});

test('aplicar regras em pendentes: conta na Geral e compra de cartão sem categoria', () => {
  const t = dados.inserir('transacoes', { usuario_id: u.id, conta_id: conta.id, valor: -30, descricao: 'UBER TRIP', data: '2026-11-10', origem: 'manual', categoria_id: geral.id });
  dados.somar('categorias_orcamento', geral.id, 'gasto_atual', 30);
  const compra = dados.novoId();
  [1, 2].forEach((n) => dados.inserir('lancamentos_cartao', { cartao_id: cartao.id, usuario_id: u.id, compra_id: compra, descricao: 'UBER EATS', valor: 10, data_compra: '2026-11-10', parcela_numero: n, total_parcelas: 2 }));
  const outra = dados.inserir('transacoes', { usuario_id: u.id, conta_id: conta.id, valor: -40, descricao: 'PADARIA', data: '2026-11-10', origem: 'manual', categoria_id: mercado.id });
  regra({ subcategoria: 'Aplicativo' });
  assert.ok(R.regraParaPendente(u.id, { origem: 'conta', descricao: 'UBER TRIP', valor: -30, contaId: conta.id }));
  const n = R.aplicarEmPendentes(u.id, [{ origem: 'conta', id: t.id }, { origem: 'cartao', cartaoId: cartao.id, compraId: compra }, { origem: 'conta', id: outra.id }]);
  assert.equal(n, 2);
  const t2 = db.prepare('SELECT * FROM transacoes WHERE id = ?').get(t.id);
  assert.equal(t2.categoria_id, transporte.id);
  assert.equal(t2.subcategoria, 'Aplicativo');
  assert.equal(t2.classificacao_origem, 'regra');
  assert.equal(db.prepare('SELECT gasto_atual FROM categorias_orcamento WHERE id = ?').get(geral.id).gasto_atual, 0);
  assert.equal(db.prepare('SELECT gasto_atual FROM categorias_orcamento WHERE id = ?').get(transporte.id).gasto_atual, 30);
  const parc = db.prepare('SELECT categoria_id, subcategoria FROM lancamentos_cartao WHERE compra_id = ?').all(compra);
  assert.ok(parc.every((p) => p.categoria_id === transporte.id && p.subcategoria === 'Aplicativo'));
  assert.equal(db.prepare('SELECT categoria_id FROM transacoes WHERE id = ?').get(outra.id).categoria_id, mercado.id); // já tinha categoria
});

test('regra pausada ou que leva à Geral não resolve pendente', () => {
  regra({ ativa: 0 });
  assert.equal(R.regraParaPendente(u.id, { origem: 'cartao', descricao: 'UBER', valor: -10, cartaoId: cartao.id }), null);
  dados.inserir('regras_categorias', { usuario_id: u.id, tipo: 'saida', padrao: 'UBER', categoria_id: geral.id, ativa: 1 });
  assert.equal(R.regraParaPendente(u.id, { origem: 'cartao', descricao: 'UBER', valor: -10, cartaoId: cartao.id }), null);
});
