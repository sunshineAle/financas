// Anotação 114.1: fatura importada fora de ordem entra na compra já registrada, e desfazer uma importação
// nunca apaga parcelas que vieram de outra.
const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'dagda-114-'));
process.env.DATA_DIR = pasta;
const db = require('../src/db');
const dados = require('../src/dados');
const { classificarFatura } = require('../src/importacao/classificar');
const { confirmar, desfazer } = require('../src/importacao/confirmar');

let u, cartao;
beforeEach(() => {
  for (const t of require('../src/dados/esquema').ORDEM.slice().reverse()) db.exec(`DELETE FROM ${t}`);
  u = dados.inserir('usuarios', { nome: 'Teste', email: 'teste@local', senha_hash: 'x' });
  cartao = dados.inserir('cartoes', { usuario_id: u.id, nome: 'Cartão', origem: 'manual', limite: 5000, dia_fechamento: 6, dia_vencimento: 12 });
});
after(() => { db.close(); fs.rmSync(pasta, { recursive: true, force: true }); });

function importar(fatura, n, total = 5) {
  const linhas = [{ idx: 0, data: '2026-08-20', descricao: `LOJA FICTICIA (Parcela 0${n} de 0${total})`, valor: -100 }];
  const periodo = { inicio: '2026-08-01', fim: '2026-12-31' };
  const cl = classificarFatura(u.id, cartao, linhas, periodo, fatura);
  const prontas = (Array.isArray(cl) ? cl : cl.linhas).map((l) => ({ ...l }));
  return confirmar(u.id, { destino: { tipo: 'fatura', id: cartao.id }, formato: 'pdf', fatura, periodo, linhas: prontas });
}
const parcelas = () => db.prepare('SELECT compra_id, parcela_numero AS n FROM lancamentos_cartao WHERE excluido_em IS NULL ORDER BY parcela_numero').all();
const numeros = () => parcelas().map((x) => x.n);

test('fatura antiga depois da nova: sem parcelas repetidas, tudo na mesma compra', () => {
  importar('2026-11', 3);
  assert.deepEqual(numeros(), [3, 4, 5]);
  importar('2026-10', 2);
  assert.deepEqual(numeros(), [2, 3, 4, 5]);
  assert.equal(new Set(parcelas().map((x) => x.compra_id)).size, 1);
});

test('desfazer a fatura antiga tira só a parcela dela', () => {
  importar('2026-11', 3);
  const antiga = importar('2026-10', 2);
  desfazer(u.id, antiga.importacaoId);
  assert.deepEqual(numeros(), [3, 4, 5]);
  importar('2026-10', 2); // reimportar volta ao mesmo lugar
  assert.deepEqual(numeros(), [2, 3, 4, 5]);
});

test('desfazer a fatura nova mantém a parcela que veio da antiga', () => {
  const nova = importar('2026-11', 3);
  importar('2026-10', 2);
  desfazer(u.id, nova.importacaoId);
  assert.deepEqual(numeros(), [2]);
  importar('2026-11', 3);
  assert.deepEqual(numeros(), [2, 3, 4, 5]);
  assert.equal(new Set(parcelas().map((x) => x.compra_id)).size, 1);
});
