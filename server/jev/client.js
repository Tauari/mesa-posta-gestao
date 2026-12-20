// Demo: no API key in the browser. Replays real Jev answers recorded for the example texts; anything else → JevError (manual setup).
import gravado from '../../gravado.js';

export const MODELO = 'jev-1.16.0';
export class JevError extends Error {
  constructor(mensagem, status = null) { super(mensagem); this.name = 'JevError'; this.status = status; }
}
export async function perguntar(state, questions) {
  const pedido = String(state.pedido ?? state.descricao_do_negocio ?? '').trim();
  const chaves = Object.keys(questions).sort().join(',');
  const r = gravado.find((g) => g.pedido.trim() === pedido && g.chaves === chaves);
  await new Promise((ok) => setTimeout(ok, 700));
  if (!r) throw new JevError('demo: texto sem resposta gravada');
  return r.resposta;
}
