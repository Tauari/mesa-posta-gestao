// Turns a seller's free-text description into a Gestão config. Jev judges; the truth table below decides.
import { catalogo } from './catalog.js';
import { perguntar, JevError } from './client.js';
import { montarPerguntas, SIM, NAO, CHOICE_MIN, DUVIDAS, ROTULO_PRODUTO } from './questions.js';

export { JevError };

const SEMPRE = ['encomendas', 'despesas'];
const ORDEM = catalogo.modulos.map((m) => m.id);
const segmentoPorId = (id) => catalogo.segmentos.find((s) => s.id === id) ?? catalogo.segmentos.find((s) => s.id === 'outro');

// Optional module ← Noul that decides it.
const MODULO_NOUL = {
  sinal: 'cobra_sinal',
  estoque: 'tem_estoque',
  entregas: 'faz_entregas',
  comissao: 'tem_revendedores',
  agenda: 'horario_marcado',
  assinaturas: 'planos_recorrentes',
  lista_compras: 'produz',
  fornecedores: 'revende',
};

const nivel = (p) => (p >= SIM ? 'sim' : p <= NAO ? 'nao' : 'duvida');
const ordenar = (ids) => ORDEM.filter((id) => ids.has(id));

/** Exact request adapt sends (exported so tests can save and rerun it). */
export function montarRequisicao(descricao) {
  return { state: { descricao_do_negocio: descricao }, questions: montarPerguntas() };
}

/** Config from catalog defaults only, no Jev call (used when Jev is down or the user picks a segment by hand). */
export function configManual({ segmento } = {}) {
  const seg = segmentoPorId(segmento);
  return {
    versao: 1,
    segmento: seg.id,
    unidade: seg.unidade_padrao,
    modulos: ordenar(new Set([...seg.modulos_padrao, ...SEMPRE])),
    vocabulario: { ...seg.vocab_padrao },
    margem_sugerida: seg.margem_padrao,
    duvidas: [],
  };
}

/** Pure decision step: Jev answers → config. Every combination of answers has an outcome here. */
export function decidir(a) {
  const noul = (id) => a[id].noul;
  const topo = (id) => ({ id: a[id].choice, p: a[id].probabilities[a[id].choice] });

  // 1. Not a business description at all → defaults for "outro", nothing to ask.
  if (nivel(noul('descreve_negocio')) === 'nao') return configManual({ segmento: 'outro' });

  // 2. Segment: Choice is trusted only when the companion Noul says some segment fits.
  const seg = topo('segmento');
  const algum = nivel(noul('algum_segmento'));
  const segId = (algum === 'sim' && seg.p >= CHOICE_MIN) || (algum === 'duvida' && seg.p >= SIM) ? seg.id : 'outro';
  const base = configManual({ segmento: segId });
  const padrao = new Set(base.modulos);

  // 3. Modules: yes → on, no → off, unsettled → segment default + ask the user.
  const sinais = Object.fromEntries(Object.entries(MODULO_NOUL).map(([m, q]) => [m, nivel(noul(q))]));
  const produz = sinais.lista_compras, revende = sinais.fornecedores;
  // Pricing: whoever makes or resells; services keep it when their segment has it (cost of material + labour hour).
  sinais.precificacao = produz === 'sim' || revende === 'sim' || padrao.has('precificacao') ? 'sim'
    : produz === 'nao' && revende === 'nao' ? 'nao' : 'duvida';

  const modulos = new Set(SEMPRE);
  const duvidas = [];
  for (const [m, n] of Object.entries(sinais)) {
    if (n === 'sim' || (n === 'duvida' && padrao.has(m))) modulos.add(m);
    if (n === 'duvida') duvidas.push({ modulo: m, pergunta: DUVIDAS[m] });
  }
  // Client list: segment default, or whenever there is an ongoing relationship with each client.
  if (padrao.has('clientes') || ['agenda', 'assinaturas', 'comissao'].some((m) => sinais[m] === 'sim')) modulos.add('clientes');

  // 4. Vocabulary and unit: pick from fixed options; fall back to the segment's defaults when unsure.
  const venda = topo('vocab_venda'), produto = topo('vocab_produto'), unidade = topo('unidade');
  return {
    ...base,
    unidade: unidade.p >= CHOICE_MIN ? unidade.id : base.unidade,
    modulos: ordenar(modulos),
    vocabulario: {
      ...base.vocabulario,
      venda: venda.p >= CHOICE_MIN ? venda.id : base.vocabulario.venda,
      produto: produto.p >= CHOICE_MIN ? ROTULO_PRODUTO[produto.id] : base.vocabulario.produto,
    },
    duvidas: ordenar(new Set(duvidas.map((d) => d.modulo))).map((m) => duvidas.find((d) => d.modulo === m)),
  };
}

/** Compact, user-explainable summary: question id → top answer + probability. */
function resumir(resp) {
  const r = { modelo: resp.model };
  for (const [id, ans] of Object.entries(resp.answers)) {
    r[id] = ans.type === 'noul'
      ? { resposta: nivel(ans.noul), p: +ans.noul.toFixed(2) }
      : { resposta: ans.choice, p: +ans.probabilities[ans.choice].toFixed(2) };
  }
  return r;
}

export async function adapt({ descricao } = {}) {
  const texto = String(descricao ?? '').trim();
  if (texto.length < 3) return { config: configManual({ segmento: 'outro' }), jev: { pulado: 'descricao_vazia' } };
  const { state, questions } = montarRequisicao(texto);
  const resp = await perguntar(state, questions); // throws JevError; never treated as an answer
  return { config: decidir(resp.answers), jev: resumir(resp) };
}
