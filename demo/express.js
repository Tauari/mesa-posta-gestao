// Just enough of Express to run the real routes in the browser: routers, middleware, error handlers, res.json/end/cookie.
const COOKIES = `mesaposta-cookies:${location.pathname.replace(/[^/]*$/, '')}`;
const lerCookies = () => JSON.parse(localStorage.getItem(COOKIES) || '{}');
const gravarCookies = (c) => localStorage.setItem(COOKIES, JSON.stringify(c));

function padrao(caminho, prefixo) {
  const chaves = [];
  const src = caminho.replace(/\/$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:(\w+)/g, (_, k) => { chaves.push(k); return '([^/]+)'; });
  return { re: new RegExp(`^${src}${prefixo ? '(?=/|$)' : '/?$'}`), chaves };
}

export function Router() {
  const camadas = [];
  const r = { camadas };
  for (const m of ['get', 'post', 'put', 'delete']) r[m] = (caminho, ...fns) => { camadas.push({ metodo: m.toUpperCase(), caminho, fns }); return r; };
  r.use = (...a) => { const caminho = typeof a[0] === 'string' ? a.shift() : ''; camadas.push({ caminho, fns: a, uso: true }); return r; };
  return r;
}

// Flattens nested routers into [{metodo, re, chaves, fn}].
function achatar(camadas, base = '') {
  const out = [];
  for (const c of camadas) {
    const caminho = base + c.caminho;
    for (const fn of c.fns) {
      if (fn?.camadas) out.push(...achatar(fn.camadas, caminho));
      else out.push({ metodo: c.metodo, fn, ...padrao(caminho, c.uso) });
    }
  }
  return out;
}

function express() {
  const app = Router();
  let lista;
  app.despachar = async (metodo, url, corpo) => {
    lista ??= achatar(app.camadas);
    const u = new URL(url, 'http://demo');
    const cookies = lerCookies();
    const req = {
      method: metodo, path: u.pathname, query: Object.fromEntries(u.searchParams), body: corpo, params: {}, ip: 'demo', secure: false,
      headers: { cookie: Object.entries(cookies).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; ') },
    };
    const res = {
      statusCode: 200, headers: {}, corpo: undefined, feito: false,
      status(c) { this.statusCode = c; return this; },
      set(k, v) { this.headers[k.toLowerCase()] = v; return this; },
      setHeader(k, v) { return this.set(k, v); },
      json(o) { this.corpo = o; this.feito = true; return this; },
      end(b) { this.corpo = b; this.feito = true; return this; },
      send(b) { return this.end(b); },
      cookie(k, v) { const c = lerCookies(); c[k] = v; gravarCookies(c); return this; },
      clearCookie(k) { const c = lerCookies(); delete c[k]; gravarCookies(c); return this; },
    };
    let erro = null;
    for (const l of lista) {
      if (l.metodo && l.metodo !== metodo) continue;
      const m = l.re.exec(req.path);
      if (!m || (erro !== null) !== (l.fn.length === 4)) continue;
      req.params = Object.fromEntries(l.chaves.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      let seguiu = false, proximo = null;
      const next = (e) => { seguiu = true; proximo = e ?? null; };
      try { await (erro !== null ? l.fn(erro, req, res, next) : l.fn(req, res, next)); } catch (e) { seguiu = true; proximo = e; }
      if (res.feito) return res;
      if (!seguiu) return res;
      erro = proximo;
    }
    if (erro) throw erro;
    return res.status(404).json({ erro: 'nao_encontrado' });
  };
  return app;
}
express.json = () => (req, res, next) => next();
export default express;
