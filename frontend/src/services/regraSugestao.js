// Sugestão de regra a partir de uma correção de categoria (anotação 52), compartilhada por Transações e A revisar (anotação 104).
export const normRegra = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

// Nome do estabelecimento sem números, datas e códigos: "IFD*BRASIL 1234" → "IFD*", "UBER *TRIP 1234" → "UBER", "PADARIA DO JOSE 0012" → "PADARIA DO JOSE".
export function trechoRegra(nome) {
  const limpo = String(nome || '').replace(/\s*\(\d+\/\d+\)\s*$/, '').trim();
  const pal = [];
  for (const tok of limpo.split(/\s+/)) {
    if (!tok) continue;
    const estrela = tok.indexOf('*');
    if (estrela > 0) { const base = tok.slice(0, estrela + 1); if (!/\d/.test(base)) pal.push(base); break; } // "IFD*BRASIL" → "IFD*"
    if (estrela === 0) break; // "*TRIP": código do adquirente
    if (/\d/.test(tok) || /^[-–·|:#/.]+$/.test(tok)) break; // número, data, código
    pal.push(tok.replace(/[-–·|:,;.]+$/, ''));
    if (pal.length >= 3) break;
  }
  const t = pal.join(' ').trim();
  return t.replace(/\*/g, '').length >= 2 ? t : '';
}

// Já existe regra do mesmo tipo para o trecho (ou que casa com o nome)?
export function jaTemRegra(regras, tipo, nomeTx, trecho) {
  const nome = normRegra(nomeTx);
  return (regras || []).some((r) => r.tipo === tipo && (normRegra(r.padrao) === normRegra(trecho) || nome.includes(normRegra(r.padrao))));
}

// Anotação 115: a regra parecida que já existe (a mesma busca de jaTemRegra), para mostrar em vez de esconder "Criar regra".
export function regraParecida(regras, tipo, nomeTx, trecho) {
  const nome = normRegra(nomeTx);
  return (regras || []).find((r) => r.tipo === tipo && (normRegra(r.padrao) === normRegra(trecho) || nome.includes(normRegra(r.padrao)))) || null;
}

// Por que a regra parecida não resolveu este lançamento (texto curto), ou '' se ela deveria resolver.
// item: { origem: 'conta'|'cartao', valor, contaId?, cartaoId? }
export function motivoRegraNaoValeu(r, item, nomeTx) {
  if (!r) return '';
  if (!r.ativa) return 'está pausada';
  if (!normRegra(nomeTx).includes(normRegra(r.padrao))) return `procura “${r.padrao}”, que não está no nome`;
  if (r.contaId && (item.origem === 'cartao' || String(r.contaId) !== String(item.contaId || ''))) return `só vale na conta ${r.contaNome || 'escolhida'}`;
  if (r.cartaoId && (item.origem !== 'cartao' || String(r.cartaoId) !== String(item.cartaoId || ''))) return `só vale no cartão ${r.cartaoNome || 'escolhido'}`;
  const v = Math.abs(Number(item.valor) || 0);
  if ((r.valorMin != null && v < r.valorMin - 0.005) || (r.valorMax != null && v > r.valorMax + 0.005)) return 'tem uma faixa de valor que não inclui este';
  return '';
}
