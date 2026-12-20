// Landing: toggles login/cadastro forms and talks to /api/auth/*.
import { api } from './api.js';
import { $, $$, msgErro } from './ui.js';


// Already logged in → straight to the tool.
api('/api/eu', { semRedirecionar: true }).then(() => location.replace('app.html')).catch(() => {});

function mostrar(qual) {
  for (const b of $$('[data-aba]')) {
    const on = b.dataset.aba === qual;
    b.setAttribute('aria-selected', on);
    b.tabIndex = on ? 0 : -1;
  }
  $('#form-entrar').hidden = qual !== 'entrar';
  $('#form-cadastro').hidden = qual !== 'cadastro';
}
for (const b of $$('[data-aba]')) b.addEventListener('click', () => mostrar(b.dataset.aba));
for (const a of $$('[data-ir]')) a.addEventListener('click', (e) => {
  e.preventDefault();
  mostrar(a.dataset.ir);
  $('#acesso').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  $(`#form-${a.dataset.ir} input`).focus({ preventScroll: true });
});
if (location.hash === '#cadastro') mostrar('cadastro');

async function enviar(form, rota, corpo) {
  const erro = form.querySelector('.erro-form');
  const btn = form.querySelector('button[type=submit]');
  erro.textContent = '';
  btn.disabled = true;
  btn.classList.add('carregando');
  try {
    await api(rota, { method: 'POST', body: corpo, semRedirecionar: true });
    location.href = 'app.html';
  } catch (e) {
    erro.textContent = msgErro(e);
    btn.disabled = false;
    btn.classList.remove('carregando');
  }
}

$('#form-entrar').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  enviar(f, '/api/auth/entrar', { email: f.email.value.trim(), senha: f.senha.value });
});
$('#form-cadastro').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  if (f.senha.value.length < 8) {
    f.querySelector('.erro-form').textContent = msgErro({ erro: 'senha_curta' });
    f.senha.focus();
    return;
  }
  enviar(f, '/api/auth/cadastro', { nome: f.nome.value.trim(), email: f.email.value.trim(), senha: f.senha.value });
});
for (const b of $$('.ver-senha')) b.addEventListener('click', () => {
  const i = b.previousElementSibling;
  const mostra = i.type === 'password';
  i.type = mostra ? 'text' : 'password';
  b.setAttribute('aria-pressed', mostra);
  b.textContent = mostra ? 'Ocultar' : 'Mostrar';
});
