// All arithmetic of Mesa Posta Gestão. Pure functions; money is rounded to cents only at output.

export const STATUS = ['Pendente', 'Confirmada', 'Entregue', 'Cancelada'];

export const centavos = (x) => Math.round((Number(x) || 0) * 100 + Number.EPSILON * 100) / 100;
const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

// Same as the sheet: IF(OR(B="",D="",E="",D=0),0,B/D*E)
export function custoIngrediente(i) {
  const usada = i?.qtd_usada, emb = i?.qtd_embalagem, preco = i?.preco_embalagem;
  if (usada == null || emb == null || preco == null || emb === 0) return 0;
  return (usada / emb) * preco;
}

// Ficha técnica: { ingredientes[], rendimento, margem } → calc (rounded)
export function precificar({ ingredientes = [], rendimento, margem } = {}) {
  const custo_total = ingredientes.reduce((s, i) => s + custoIngrediente(i), 0);
  const rend = num(rendimento);
  const m = margem == null ? 0.5 : num(margem);
  const custo_unidade = rend === 0 ? 0 : custo_total / rend;
  const preco_unidade = m >= 1 ? 0 : custo_unidade / (1 - m);
  const preco_total = preco_unidade * rend;
  return {
    custo_total: centavos(custo_total),
    custo_unidade: centavos(custo_unidade),
    preco_unidade: centavos(preco_unidade),
    preco_total: centavos(preco_total),
    lucro: centavos(preco_total - custo_total),
  };
}

// Same as the sheet: IF(F="",0,F-IF(G="",0,G))
export const faltaReceber = (e) => (e?.valor_total == null ? 0 : num(e.valor_total) - num(e.sinal_recebido));

// Money already in hand for an order: everything if delivered, otherwise the deposit.
const recebidoDe = (e) => (e.status === 'Entregue' ? num(e.valor_total) : num(e.sinal_recebido));
// Matches the sheet's Resumo: remaining excludes Canceladas and Entregues.
const aReceberDe = (e) => (e.status === 'Entregue' ? 0 : faltaReceber(e));

export const dataDe = (s) => (typeof s === 'string' ? s.slice(0, 10) : '');

export function somaDias(iso, n) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const hojeLocal = () => new Date().toLocaleDateString('sv-SE');

export function periodoPadrao(hoje = hojeLocal()) {
  const de = hoje.slice(0, 8) + '01';
  const ate = somaDias(somaDias(de, 32).slice(0, 8) + '01', -1);
  return { de, ate };
}

/**
 * encomendas: [{ id, dados, criado_em }], despesas: [{ dados }], estoque: [{ dados }]
 * opts: { de, ate, hoje, sinal: bool (module enabled), vocab }
 */
export function dashboard({ encomendas = [], despesas = [], estoque = [] }, { de, ate, hoje = hojeLocal(), sinal = false, vocab = {} } = {}) {
  const dentro = (d) => d >= de && d <= ate;
  const enc = encomendas.map((r) => ({ id: r.id, ...r.dados, _data: dataDe(r.dados?.data_pedido) || dataDe(r.criado_em) }));
  const doPeriodo = enc.filter((e) => dentro(e._data));
  const validas = doPeriodo.filter((e) => e.status !== 'Cancelada');
  const desp = despesas.map((r) => ({ ...r.dados, _data: dataDe(r.dados?.data) || dataDe(r.criado_em) })).filter((d) => dentro(d._data));

  const faturamento = validas.reduce((s, e) => s + num(e.valor_total), 0);
  const recebido = validas.reduce((s, e) => s + recebidoDe(e), 0);
  const a_receber = validas.reduce((s, e) => s + aReceberDe(e), 0);
  const totDesp = desp.reduce((s, d) => s + num(d.valor), 0);

  const dias = new Map();
  for (let d = de; d <= ate; d = somaDias(d, 1)) dias.set(d, { data: d, faturamento: 0, despesas: 0 });
  for (const e of validas) dias.get(e._data).faturamento += num(e.valor_total);
  for (const d of desp) dias.get(d._data).despesas += num(d.valor);
  const serie = [...dias.values()].map((p) => ({ data: p.data, faturamento: centavos(p.faturamento), despesas: centavos(p.despesas) }));

  const por_status = Object.fromEntries(STATUS.map((s) => [s, 0]));
  for (const e of doPeriodo) if (e.status in por_status) por_status[e.status]++;

  const prods = new Map();
  for (const e of validas) {
    const nome = String(e.produto || '').trim() || '(sem nome)';
    const p = prods.get(nome.toLowerCase()) || { nome, qtd: 0, valor: 0 };
    p.qtd += e.quantidade == null ? 1 : num(e.quantidade);
    p.valor += num(e.valor_total);
    prods.set(nome.toLowerCase(), p);
  }
  const top_produtos = [...prods.values()].sort((a, b) => b.valor - a.valor || b.qtd - a.qtd).slice(0, 5)
    .map((p) => ({ nome: p.nome, qtd: p.qtd, valor: centavos(p.valor) }));

  // Upcoming deliveries and alerts look at all orders, not just the period.
  const abertas = enc.filter((e) => e.status !== 'Cancelada' && e.status !== 'Entregue');
  const proximas_entregas = abertas.filter((e) => dataDe(e.data_entrega) >= hoje)
    .sort((a, b) => dataDe(a.data_entrega).localeCompare(dataDe(b.data_entrega)))
    .slice(0, 10)
    .map((e) => ({ id: e.id, cliente: e.cliente || '', produto: e.produto || '', data_entrega: dataDe(e.data_entrega), falta_receber: centavos(faltaReceber(e)) }));

  const alertas = [];
  const venda = (vocab.venda || 'Encomenda').toLowerCase();
  for (const r of estoque) {
    const q = r.dados?.quantidade, min = r.dados?.minimo;
    if (typeof q === 'number' && typeof min === 'number' && q < min) {
      alertas.push({ tipo: 'estoque_baixo', texto: `${r.dados.produto || 'Item'} está abaixo do mínimo (${q} de ${min}).` });
    }
  }
  const amanha = somaDias(hoje, 1);
  for (const e of abertas) {
    const d = dataDe(e.data_entrega);
    if (sinal && num(e.valor_total) > 0 && num(e.sinal_recebido) === 0) {
      alertas.push({ tipo: 'sinal_pendente', texto: `${e.cliente || 'Cliente'}: ${venda} de ${e.produto || 'produto'} ainda sem sinal.` });
    }
    if (d === hoje || d === amanha) {
      alertas.push({ tipo: 'entrega_hoje', texto: `${d === hoje ? 'Hoje' : 'Amanhã'}: entregar ${e.produto || venda} para ${e.cliente || 'cliente'}.` });
    }
  }

  return {
    kpis: {
      faturamento: centavos(faturamento),
      recebido: centavos(recebido),
      a_receber: centavos(a_receber),
      despesas: centavos(totDesp),
      lucro_estimado: centavos(faturamento - totDesp),
      qtd_vendas: validas.length,
      ticket_medio: centavos(validas.length ? faturamento / validas.length : 0),
    },
    serie, por_status, top_produtos, proximas_entregas, alertas,
  };
}
