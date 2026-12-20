import { Router } from 'express';
import { dashboard, periodoPadrao, somaDias } from '../calc.js';
import { ErroValidacao, lerNegocio } from './negocio.js';
import { listarRegistros } from './registros.js';
import { gerarPlanilha } from '../export-xlsx.js';

const dataValida = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'))
  && new Date(s + 'T00:00:00Z').toISOString().startsWith(s);

export const painelRouter = Router();

painelRouter.get('/dashboard', (req, res) => {
  const padrao = periodoPadrao();
  const de = req.query.de ?? padrao.de;
  const ate = req.query.ate ?? padrao.ate;
  if (!dataValida(de) || !dataValida(ate) || de > ate) throw new ErroValidacao('periodo_invalido', 'Período inválido.');
  if (somaDias(de, 366) < ate) throw new ErroValidacao('periodo_longo', 'Escolha um período de até um ano.');

  const { config } = lerNegocio(req.user.id);
  const ativo = (m) => !!config?.modulos.includes(m);
  const regs = (m) => (ativo(m) ? listarRegistros(req.user.id, m) : []);
  res.json(dashboard(
    { encomendas: regs('encomendas'), despesas: regs('despesas'), estoque: regs('estoque') },
    { de, ate, sinal: ativo('sinal'), vocab: config?.vocabulario },
  ));
});

painelRouter.get('/exportar.xlsx', async (req, res) => {
  const { config } = lerNegocio(req.user.id);
  if (!config) throw new ErroValidacao('sem_config', 'Configure seu negócio primeiro.');
  const wb = gerarPlanilha(config, (m) => listarRegistros(req.user.id, m));
  const nome = `planilha-${config.segmento.replace(/[^a-z0-9_-]/gi, '')}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${nome}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.end(Buffer.from(await wb.xlsx.writeBuffer()));
});
