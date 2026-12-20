import './demo/globais.js';
const express = (await import('express')).default;
const { salvar } = await import('node:sqlite');
const { carregarExcel } = await import('exceljs');
const app = express();
const { authRouter, requireUser } = await import('./server/auth.js');
const { catalogoRouter, negocioRouter } = await import('./server/routes/negocio.js');
const { registrosRouter } = await import('./server/routes/registros.js');
const { painelRouter } = await import('./server/routes/painel.js');
app.use('/api', authRouter, catalogoRouter);
app.use('/api', requireUser, negocioRouter, registrosRouter, painelRouter);
app.use('/api', (req, res) => res.status(404).json({ erro: 'nao_encontrado', mensagem: 'Rota não encontrada.' }));
app.use((err, req, res, next) => {
  if (err.erro && err.status) return res.status(err.status).json({ erro: err.erro, mensagem: err.message });
  console.error(err);
  res.status(500).json({ erro: 'erro_interno', mensagem: 'Algo deu errado. Tente de novo.' });
});
export async function despachar(metodo, url, corpo) {
  if (url.includes('.xlsx')) await carregarExcel();
  const res = await app.despachar(metodo, url, corpo === undefined ? undefined : JSON.parse(JSON.stringify(corpo)));
  salvar();
  return res;
}
