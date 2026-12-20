import { Router } from 'express';
import { db } from '../db.js';
import { catalogo } from '../jev/catalog.js';
import { adapt, configManual, JevError } from '../jev/adapt.js';

const LIMITE_TEXTO = 2000;
const JEV_POR_HORA = 30;
const OBRIGATORIOS = ['encomendas', 'despesas'];

export class ErroValidacao extends Error {
  constructor(erro, mensagem) { super(mensagem); this.erro = erro; this.status = 400; }
}

const idDe = (x) => (typeof x === 'string' ? x : x?.id);
const curto = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

// Rebuilds a config from untrusted input keeping only catalog ids; throws ErroValidacao.
export function sanearConfig(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw new ErroValidacao('config_invalida', 'Configuração inválida.');
  const segmentos = new Set(catalogo.segmentos.map(idDe));
  const unidades = new Set(catalogo.unidades.map(idDe));
  const modulos = new Set(catalogo.modulos.map(idDe));
  if (!segmentos.has(c.segmento) && c.segmento !== 'outro') throw new ErroValidacao('segmento_invalido', 'Segmento desconhecido.');
  if (!unidades.has(c.unidade)) throw new ErroValidacao('unidade_invalida', 'Unidade desconhecida.');
  if (!Array.isArray(c.modulos)) throw new ErroValidacao('modulos_invalidos', 'Lista de módulos inválida.');
  const ruim = c.modulos.find((m) => !modulos.has(m));
  if (ruim !== undefined) throw new ErroValidacao('modulo_invalido', `Módulo desconhecido: ${String(ruim).slice(0, 40)}`);
  const lista = [...new Set(c.modulos)];
  for (const m of OBRIGATORIOS) if (!lista.includes(m)) lista.push(m);

  const vocabulario = {};
  if (c.vocabulario && typeof c.vocabulario === 'object') {
    for (const [k, v] of Object.entries(c.vocabulario).slice(0, 20)) {
      const val = curto(v, 40);
      if (/^[a-z_]{1,30}$/.test(k) && val) vocabulario[k] = val;
    }
  }
  const m = Number(c.margem_sugerida);
  const margem_sugerida = Number.isFinite(m) && m >= 0 && m < 1 ? m : 0.5;
  const duvidas = (Array.isArray(c.duvidas) ? c.duvidas : []).slice(0, 20)
    .filter((d) => d && typeof d === 'object')
    .map((d) => ({ ...(d.modulo && modulos.has(d.modulo) ? { modulo: d.modulo } : {}), pergunta: curto(d.pergunta, 300) }))
    .filter((d) => d.pergunta);
  return { versao: 1, segmento: c.segmento, unidade: c.unidade, modulos: lista, vocabulario, margem_sugerida, duvidas };
}

export function lerNegocio(userId) {
  const row = db.prepare('SELECT config, descricao FROM negocios WHERE user_id = ?').get(userId);
  return row ? { config: JSON.parse(row.config), descricao: row.descricao } : { config: null };
}

function salvar(userId, config, descricao) {
  db.prepare(`INSERT INTO negocios (user_id, config, descricao) VALUES (?, ?, ?)
              ON CONFLICT(user_id) DO UPDATE SET config = excluded.config, descricao = COALESCE(excluded.descricao, negocios.descricao), atualizado_em = datetime('now')`)
    .run(userId, JSON.stringify(config), descricao ?? null);
}

export const catalogoRouter = Router();
catalogoRouter.get('/catalogo', (req, res) => res.json(catalogo));

export const negocioRouter = Router();

negocioRouter.get('/negocio', (req, res) => res.json(lerNegocio(req.user.id)));

negocioRouter.put('/negocio', (req, res) => {
  const config = sanearConfig(req.body?.config);
  salvar(req.user.id, config);
  res.json({ config });
});

negocioRouter.post('/negocio/manual', async (req, res) => {
  const segmento = req.body?.segmento;
  if (segmento !== 'outro' && !catalogo.segmentos.some((s) => idDe(s) === segmento)) {
    throw new ErroValidacao('segmento_invalido', 'Segmento desconhecido.');
  }
  const config = sanearConfig(await configManual({ segmento }));
  salvar(req.user.id, config);
  res.json({ config });
});

negocioRouter.post('/adaptar', async (req, res) => {
  const descricao = typeof req.body?.descricao === 'string' ? req.body.descricao.trim() : '';
  if (!descricao) throw new ErroValidacao('descricao_obrigatoria', 'Conte um pouco sobre o seu negócio.');
  if (descricao.length > LIMITE_TEXTO) throw new ErroValidacao('texto_longo', `Use no máximo ${LIMITE_TEXTO} caracteres.`);

  const agora = Date.now();
  db.prepare('DELETE FROM uso_jev WHERE em < ?').run(agora - 3600_000);
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM uso_jev WHERE user_id = ?').get(req.user.id);
  if (n >= JEV_POR_HORA) return res.status(429).json({ erro: 'limite_jev', mensagem: 'Você atingiu o limite de 30 adaptações por hora. Tente mais tarde.' });
  // Counted before the call so failed attempts also count toward the limit.
  db.prepare('INSERT INTO uso_jev (user_id, em) VALUES (?, ?)').run(req.user.id, agora);

  let resultado;
  try {
    resultado = await adapt({ descricao });
  } catch (e) {
    if (e instanceof JevError) {
      console.error('Jev indisponível:', e.message);
      return res.status(502).json({ erro: 'jev_indisponivel', mensagem: 'Não conseguimos falar com o Jev agora. Você pode montar sua planilha escolhendo o tipo de negócio.' });
    }
    throw e;
  }
  const config = sanearConfig(resultado?.config);
  salvar(req.user.id, config, descricao);
  res.json({ config, jev: resultado?.jev ?? {} });
});
