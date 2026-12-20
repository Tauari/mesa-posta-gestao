import { Router } from 'express';
import { db } from '../db.js';
import { catalogo } from '../jev/catalog.js';
import { precificar, faltaReceber, hojeLocal, centavos } from '../calc.js';
import { ErroValidacao, lerNegocio } from './negocio.js';

const LIMITE_TEXTO = 2000;
const MAX_REGISTROS = 5000; // per user per module
const MAX_INGREDIENTES = 60;

// Fields a module accepts. `sinal` has no records of its own: its fields extend `encomendas`.
export function camposDoModulo(config, modulo) {
  const mod = (id) => catalogo.modulos.find((m) => m.id === id);
  const campos = [...(mod(modulo)?.campos || [])];
  if (modulo === 'encomendas' && config.modulos.includes('sinal')) {
    const i = campos.findIndex((c) => c.id === 'valor_total');
    campos.splice(i < 0 ? campos.length : i + 1, 0, ...(mod('sinal')?.campos || [])); // same column order as the original sheet
  }
  return campos.filter((c) => c.id !== 'ingredientes');
}

export const moduloComRegistros = (config, modulo) => modulo !== 'sinal' && config.modulos.includes(modulo);

function numero(v, campo) {
  if (typeof v === 'string') v = v.trim().replace(/\s|R\$/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || Math.abs(n) > 1e9) throw new ErroValidacao('campo_invalido', `${campo.rotulo}: número inválido.`);
  return n;
}

function texto(v, rotulo, max = LIMITE_TEXTO) {
  if (typeof v === 'number') v = String(v);
  if (typeof v !== 'string') throw new ErroValidacao('campo_invalido', `${rotulo}: texto inválido.`);
  v = v.trim();
  if (v.length > max) throw new ErroValidacao('texto_longo', `${rotulo}: use no máximo ${max} caracteres.`);
  return v;
}

function coagir(campo, v) {
  if (v === null || v === undefined || v === '') return null;
  switch (campo.tipo) {
    case 'numero': return numero(v, campo);
    case 'moeda': return centavos(numero(v, campo));
    case 'porcentagem': {
      let n = numero(v, campo);
      if (n > 1) n /= 100;
      if (n < 0 || n > 1) throw new ErroValidacao('campo_invalido', `${campo.rotulo}: porcentagem inválida.`);
      return n;
    }
    case 'data': {
      const s = String(v).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) !== s) {
        throw new ErroValidacao('campo_invalido', `${campo.rotulo}: data inválida (use AAAA-MM-DD).`);
      }
      return s;
    }
    case 'opcao': {
      const s = texto(v, campo.rotulo, 200);
      if (Array.isArray(campo.opcoes) && campo.opcoes.length && !campo.opcoes.includes(s)) {
        throw new ErroValidacao('campo_invalido', `${campo.rotulo}: opção inválida.`);
      }
      return s;
    }
    default: return texto(v, campo.rotulo);
  }
}

function ingredientes(lista) {
  if (lista == null) return [];
  if (!Array.isArray(lista) || lista.length > MAX_INGREDIENTES) throw new ErroValidacao('campo_invalido', `Ingredientes: lista inválida (máx. ${MAX_INGREDIENTES}).`);
  const n = (v, rotulo) => coagir({ tipo: 'numero', rotulo }, v);
  return lista.map((i) => {
    if (!i || typeof i !== 'object') throw new ErroValidacao('campo_invalido', 'Ingrediente inválido.');
    return {
      nome: i.nome == null ? '' : texto(i.nome, 'Ingrediente', 200),
      qtd_usada: n(i.qtd_usada, 'Qtd. usada'),
      unidade: i.unidade == null ? '' : texto(i.unidade, 'Unidade', 20),
      qtd_embalagem: n(i.qtd_embalagem, 'Qtd. da embalagem'),
      preco_embalagem: n(i.preco_embalagem, 'Preço da embalagem'),
    };
  });
}

// Validates and coerces untrusted `dados` (merged over `anteriores` on update).
export function sanearDados(config, modulo, dados, anteriores = {}) {
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) throw new ErroValidacao('dados_invalidos', 'Dados inválidos.');
  const padrao = {
    encomendas: { status: 'Pendente', data_pedido: hojeLocal() },
    despesas: { data: hojeLocal() },
    precificacao: { margem: config.margem_sugerida ?? 0.5 },
  }[modulo] || {};
  const saida = {};
  for (const campo of camposDoModulo(config, modulo)) {
    const v = (campo.id in dados ? coagir(campo, dados[campo.id]) : anteriores[campo.id] ?? null) ?? padrao[campo.id] ?? null;
    if (v === null && campo.obrigatorio) throw new ErroValidacao('campo_obrigatorio', `Preencha: ${campo.rotulo}.`);
    if (v !== null) saida[campo.id] = v;
  }
  if (modulo === 'precificacao') {
    saida.ingredientes = 'ingredientes' in dados ? ingredientes(dados.ingredientes) : anteriores.ingredientes || [];
    if (saida.margem >= 1) throw new ErroValidacao('campo_invalido', 'A margem precisa ser menor que 100%.');
  }
  return saida;
}

export function comCalculo(modulo, item) {
  if (modulo === 'precificacao') return { ...item, calc: precificar(item.dados) };
  if (modulo === 'encomendas') return { ...item, calc: { falta_receber: centavos(faltaReceber(item.dados)) } };
  return item;
}

export function listarRegistros(userId, modulo) {
  return db.prepare('SELECT id, dados, criado_em, atualizado_em FROM registros WHERE user_id = ? AND modulo = ? ORDER BY id')
    .all(userId, modulo).map((r) => ({ id: r.id, dados: JSON.parse(r.dados), criado_em: r.criado_em, atualizado_em: r.atualizado_em }));
}

function configOu400(userId, modulo) {
  const { config } = lerNegocio(userId);
  if (!config) throw new ErroValidacao('sem_config', 'Configure seu negócio primeiro.');
  if (!moduloComRegistros(config, modulo)) throw new ErroValidacao('modulo_invalido', 'Esse módulo não está ativo na sua planilha.');
  return config;
}

function idOu400(v) {
  const id = Number(v);
  if (!Number.isSafeInteger(id) || id <= 0) throw new ErroValidacao('id_invalido', 'Registro inválido.');
  return id;
}

function lerUm(userId, modulo, id) {
  const r = db.prepare('SELECT id, dados, criado_em, atualizado_em FROM registros WHERE id = ? AND user_id = ? AND modulo = ?').get(id, userId, modulo);
  if (!r) throw new ErroValidacao('registro_inexistente', 'Registro não encontrado.');
  return { id: r.id, dados: JSON.parse(r.dados), criado_em: r.criado_em, atualizado_em: r.atualizado_em };
}

export const registrosRouter = Router();

registrosRouter.get('/registros/:modulo', (req, res) => {
  const { modulo } = req.params;
  configOu400(req.user.id, modulo);
  res.json({ itens: listarRegistros(req.user.id, modulo).map((i) => comCalculo(modulo, i)) });
});

registrosRouter.post('/registros/:modulo', (req, res) => {
  const { modulo } = req.params;
  const config = configOu400(req.user.id, modulo);
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM registros WHERE user_id = ? AND modulo = ?').get(req.user.id, modulo);
  if (n >= MAX_REGISTROS) throw new ErroValidacao('limite_registros', `Limite de ${MAX_REGISTROS} registros por módulo.`);
  const dados = sanearDados(config, modulo, req.body?.dados);
  const id = Number(db.prepare('INSERT INTO registros (user_id, modulo, dados) VALUES (?, ?, ?)').run(req.user.id, modulo, JSON.stringify(dados)).lastInsertRowid);
  res.status(201).json({ item: comCalculo(modulo, lerUm(req.user.id, modulo, id)) });
});

registrosRouter.put('/registros/:modulo/:id', (req, res) => {
  const { modulo } = req.params;
  const config = configOu400(req.user.id, modulo);
  const id = idOu400(req.params.id);
  const atual = lerUm(req.user.id, modulo, id);
  const dados = sanearDados(config, modulo, req.body?.dados, atual.dados);
  db.prepare("UPDATE registros SET dados = ?, atualizado_em = datetime('now') WHERE id = ? AND user_id = ? AND modulo = ?")
    .run(JSON.stringify(dados), id, req.user.id, modulo);
  res.json({ item: comCalculo(modulo, lerUm(req.user.id, modulo, id)) });
});

registrosRouter.delete('/registros/:modulo/:id', (req, res) => {
  const { modulo } = req.params;
  configOu400(req.user.id, modulo);
  const id = idOu400(req.params.id);
  const r = db.prepare('DELETE FROM registros WHERE id = ? AND user_id = ? AND modulo = ?').run(id, req.user.id, modulo);
  if (!r.changes) throw new ErroValidacao('registro_inexistente', 'Registro não encontrado.');
  res.status(204).end();
});
