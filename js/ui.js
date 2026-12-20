// Small UI helpers shared by the pages: escaping, pt-BR formatting, toasts, confirm dialog.
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const num = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
export const fmtMoeda = (v) => moeda.format(Number(v) || 0);
export const fmtNum = (v) => num.format(Number(v) || 0);
export const fmtMoedaCurta = (v) => {
  const n = Number(v) || 0;
  if (Math.abs(n) >= 1000) return 'R$ ' + num.format(Math.round(n / 100) / 10) + ' mil';
  return 'R$ ' + num.format(Math.round(n));
};
// Accepts "1.234,56", "1234.5", "12" → number; "" → null.
export function parseNum(s) {
  if (s === null || s === undefined) return null;
  let t = String(s).replace(/[^\d,.-]/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if ((t.match(/\./g) || []).length > 1) t = t.replace(/\./g, '');
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
const dec2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const moedaInput = (v) => (v === null || v === undefined || v === '' ? '' : dec2.format(Number(v)));
export const numInput = (v) => (v === null || v === undefined || v === '' ? '' : num.format(Number(v)).replace(/\./g, ''));

// ISO "YYYY-MM-DD" ↔ display "dd/mm/aaaa" without timezone shifts.
export const fmtData = (iso) => {
  if (!iso) return '';
  const [a, m, d] = String(iso).slice(0, 10).split('-');
  return d ? `${d}/${m}/${a}` : String(iso);
};
export const isoLocal = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
export const hoje = () => isoLocal(new Date());
export const diasAte = (iso) => {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number);
  const alvo = new Date(a, m - 1, d);
  const h = new Date(); h.setHours(0, 0, 0, 0);
  return Math.round((alvo - h) / 86400000);
};

export const debounce = (fn, ms = 600) => {
  let t;
  const f = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  f.agora = (...a) => { clearTimeout(t); fn(...a); };
  return f;
};

export function toast(msg, tipo = 'ok') {
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = 'toast toast-' + tipo;
  el.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
  el.textContent = msg;
  box.append(el);
  setTimeout(() => { el.classList.add('sai'); setTimeout(() => el.remove(), 300); }, tipo === 'erro' ? 5000 : 2800);
}

// Promise-based confirm using the shared <dialog id="confirmar">.
export function confirmar(texto, { ok = 'Excluir', perigo = true } = {}) {
  const d = $('#confirmar');
  d.innerHTML = `<form method="dialog" class="dlg-corpo">
    <p class="dlg-texto">${esc(texto)}</p>
    <div class="acoes"><button value="nao" class="btn btn-sec">Cancelar</button>
    <button value="sim" class="btn ${perigo ? 'btn-perigo' : 'btn-pri'}">${esc(ok)}</button></div></form>`;
  d.showModal();
  d.querySelector('[value=nao]').focus();
  return new Promise((res) => d.addEventListener('close', () => res(d.returnValue === 'sim'), { once: true }));
}

const MSG = {
  rede: 'Sem conexão com o servidor. Verifique sua internet e tente de novo.',
  email_em_uso: 'Este e-mail já tem cadastro. Tente entrar.',
  credenciais_invalidas: 'E-mail ou senha incorretos.',
  senha_curta: 'A senha precisa ter pelo menos 8 caracteres.',
  email_invalido: 'Confira o e-mail digitado.',
  dados_invalidos: 'Confira os campos preenchidos.',
  texto_longo: 'O texto passou de 2000 caracteres. Resuma um pouco.',
  limite_jev: 'Você usou o assistente muitas vezes nesta hora. Tente mais tarde ou monte manualmente.',
  jev_indisponivel: 'O assistente está indisponível agora.',
  muitas_tentativas: 'Muitas tentativas. Espere alguns minutos e tente de novo.',
  nao_encontrado: 'Não encontramos esse registro.',
};
export function msgErro(e) {
  if (e?.erro && MSG[e.erro]) return MSG[e.erro];
  if (e?.status === 429) return MSG.muitas_tentativas;
  return e?.mensagem || 'Algo deu errado. Tente de novo.';
}
