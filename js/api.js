// Demo: same contract as the real api.js, but the "server" runs in this browser (servidor.js).
import { despachar } from '../servidor.js';

export async function api(path, { method = 'GET', body, semRedirecionar = false } = {}) {
  let r;
  try {
    r = await despachar(method, path, body);
  } catch (e) {
    console.error(e);
    throw { status: 0, erro: 'rede' };
  }
  if (r.statusCode === 401 && !semRedirecionar) {
    location.href = './';
    throw { status: 401, erro: 'nao_autenticado' };
  }
  if (r.statusCode === 204) return null;
  if (r.statusCode >= 400) throw { status: r.statusCode, erro: 'erro_servidor', ...(r.corpo || {}) };
  return r.corpo;
}

// Excel download links point at /api/...xlsx; here the file is built in the browser instead.
document.addEventListener('click', async (e) => {
  const a = e.target.closest?.('a[download][href*="api/"]');
  if (!a) return;
  e.preventDefault();
  const r = await despachar('GET', a.getAttribute('href')).catch(() => ({ statusCode: 0, corpo: null, headers: {} }));
  if (r.statusCode !== 200) { alert(r.corpo?.mensagem || 'Não deu para gerar a planilha agora.'); return; }
  const nome = /filename="([^"]+)"/.exec(r.headers['content-disposition'] || '')?.[1] || 'planilha.xlsx';
  const url = URL.createObjectURL(new Blob([r.corpo], { type: r.headers['content-type'] }));
  Object.assign(document.createElement('a'), { href: url, download: nome }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
});
