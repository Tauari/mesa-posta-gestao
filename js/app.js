// Mesa Posta Gestão — shell, router, onboarding (adaptação) and Ajustes.
import { api } from './api.js';
import { $, $$, esc, toast, msgErro, parseNum } from './ui.js';
import { icone } from './icones.js';
import { S, modCat, nomeModulo, plural, SEM_ABA } from './estado.js';
import { renderPainel } from './painel.js';
import { renderModulo } from './registros.js';


const main = $('#principal');
const folha = $('#folha');

const EXEMPLOS = [
  ['Confeitaria', 'Faço bolos de pote e bolos decorados por encomenda em casa. Cobro 50% de sinal, entrego em alguns bairros com taxa e compro ingredientes toda semana.'],
  ['Moda', 'Revendo roupas femininas pelo Instagram e WhatsApp. Tenho estoque de peças, vendo também por revendedoras que ganham comissão, e envio pelos Correios.'],
  ['Beleza', 'Sou manicure e designer de sobrancelhas, atendo com horário marcado no meu espaço e vendo pacotes mensais para clientes fixas.'],
];

// ---------- navegação ----------
function abas() {
  return [
    { id: 'painel', nome: 'Painel', href: '#painel', ic: 'painel' },
    ...S.config.modulos.filter((m) => !SEM_ABA.has(m) && modCat(m)).map((m) => ({ id: 'm/' + m, nome: nomeModulo(m), href: '#m/' + m, ic: m })),
    { id: 'ajustes', nome: 'Ajustes', href: '#ajustes', ic: 'ajustes' },
  ];
}

function montarNav(atual) {
  const todas = abas();
  const cur = (a) => (a.id === atual ? ' aria-current="page"' : '');
  $('#nav-lateral').innerHTML = todas.map((a) => `<a href="${a.href}"${cur(a)}>${icone(a.ic)}<span>${esc(a.nome)}</span></a>`).join('');
  $('#usuario').innerHTML = S.usuario ? `Conectado como<br><b>${esc(S.usuario.nome || S.usuario.email)}</b>` : '';
  // Mobile: up to 5 slots; overflow goes into a "Mais" sheet.
  const visiveis = todas.length <= 5 ? todas : todas.slice(0, 4);
  const resto = todas.length <= 5 ? [] : todas.slice(4);
  const maisAtivo = resto.some((a) => a.id === atual);
  $('#abas-mob').innerHTML = visiveis.map((a) => `<a href="${a.href}"${cur(a)}>${icone(a.ic)}<span>${esc(a.nome)}</span></a>`).join('') +
    (resto.length ? `<button type="button" id="btn-mais"${maisAtivo ? ' aria-current="page"' : ''} aria-haspopup="dialog">${icone('mais')}<span>Mais</span></button>` : '');
  $('#lateral').hidden = false;
  $('#abas-mob').hidden = false;
  $('#btn-mais')?.addEventListener('click', () => {
    folha.innerHTML = `<div class="folha-topo"><h2 id="folha-tit">Mais seções</h2><button class="btn-icone" data-fechar aria-label="Fechar">${icone('fechar')}</button></div>
      <div class="folha-corpo"><nav class="menu-mais" aria-label="Mais seções">${resto.map((a) => `<a href="${a.href}"${cur(a)}>${icone(a.ic)}${esc(a.nome)}</a>`).join('')}</nav></div>`;
    folha.querySelector('[data-fechar]').onclick = () => folha.close();
    folha.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => folha.close()));
    folha.showModal();
  });
}

function esconderNav() {
  $('#lateral').hidden = true;
  $('#abas-mob').hidden = true;
}

let primeira = true;
function rota() {
  if (!S.config) return onboarding();
  const h = decodeURIComponent(location.hash.slice(1)) || 'painel';
  if (h === 'painel') { montarNav(h); renderPainel(main); }
  else if (h === 'ajustes') { montarNav(h); renderAjustes(); }
  else if (h.startsWith('m/') && S.config.modulos.includes(h.slice(2)) && !SEM_ABA.has(h.slice(2))) { montarNav(h); renderModulo(main, h.slice(2)); }
  else { location.replace('#painel'); return; }
  document.title = `${abas().find((a) => a.id === h)?.nome || 'Painel'} · Mesa Posta Gestão`;
  if (!primeira) { scrollTo(0, 0); main.focus({ preventScroll: true }); }
  primeira = false;
}
addEventListener('hashchange', rota);

// ---------- onboarding ----------
function onboarding(textoInicial = '') {
  esconderNav();
  const voltar = !!S.config;
  main.innerHTML = `<section class="onb">
    <div class="onb-topo">
      <div class="vazio" style="padding:0"><div class="ilus">${icone('magica')}</div></div>
      <h1>Conte sobre seu negócio</h1>
      <p>Escreva do seu jeito o que você vende e como trabalha. O Jev lê e monta a planilha com os controles certos para você.</p>
    </div>
    <form class="cartao pilha" id="f-adapt" novalidate>
      <div class="campo">
        <label for="desc">Como funciona o seu negócio?</label>
        <textarea id="desc" maxlength="2000" required placeholder="Ex.: Vendo marmitas congeladas por encomenda, entrego no bairro e cobro metade adiantado…" aria-describedby="cont">${esc(textoInicial)}</textarea>
        <p class="contador" id="cont">0 / 2000</p>
      </div>
      <div>
        <p class="rotulo" id="ex-tit">Sem ideia de como começar? Toque num exemplo:</p>
        <div class="exemplos" role="group" aria-labelledby="ex-tit">
          ${EXEMPLOS.map(([t, d], i) => `<button type="button" class="exemplo" data-ex="${i}"><b>${t}:</b> ${esc(d)}</button>`).join('')}
        </div>
      </div>
      <p class="erro-form" role="alert"></p>
      <button type="submit" class="btn btn-acao btn-grande btn-bloco">${icone('magica')} Montar minha planilha</button>
      ${voltar ? '<a href="#ajustes" class="btn btn-texto" id="cancelar">Voltar sem mudar nada</a>' : ''}
    </form>
  </section>`;
  const ta = $('#desc');
  const cont = () => ($('#cont').textContent = `${ta.value.length} / 2000`);
  cont();
  ta.addEventListener('input', cont);
  $$('[data-ex]').forEach((b) => b.addEventListener('click', () => { ta.value = EXEMPLOS[b.dataset.ex][1]; cont(); ta.focus(); }));
  $('#cancelar')?.addEventListener('click', (e) => { e.preventDefault(); location.hash = 'ajustes'; rota(); });
  $('#f-adapt').addEventListener('submit', async (e) => {
    e.preventDefault();
    const descricao = ta.value.trim();
    const erro = $('#f-adapt .erro-form');
    if (descricao.length < 10) { erro.textContent = 'Escreva um pouco mais sobre o que você vende (pelo menos uma frase).'; ta.setAttribute('aria-invalid', 'true'); ta.focus(); return; }
    main.innerHTML = `<section class="onb"><div class="cartao pensando" role="status">
      <div class="pontinhos" aria-hidden="true"><i></i><i></i><i></i></div>
      <h2>O Jev está lendo sobre o seu negócio…</h2><p class="suave">Escolhendo módulos, unidade e nomes. Leva alguns segundos.</p></div></section>`;
    try {
      const r = await api('/api/adaptar', { method: 'POST', body: { descricao } });
      S.descricao = descricao;
      revisar(r.config, r.jev);
    } catch (err) {
      if (err.erro === 'jev_indisponivel' || err.status === 502) return manual(descricao);
      onboarding(descricao);
      $('#f-adapt .erro-form').textContent = msgErro(err);
    }
  });
}

function manual(descricao) {
  esconderNav();
  const segs = S.catalogo.segmentos || [];
  main.innerHTML = `<section class="onb">
    <div class="onb-topo"><h1>Vamos montar juntos</h1></div>
    <div class="aviso" role="status"><b>O assistente não respondeu agora.</b>Sem problema: escolha o tipo de negócio mais parecido com o seu e a gente começa com os controles mais usados nele. Você ajusta tudo na próxima tela.</div>
    <form class="cartao pilha" id="f-manual">
      <fieldset><legend>Qual é o seu ramo?</legend>
        <div class="lista-toggles">${segs.map((s, i) => `<label class="toggle"><input type="radio" name="seg" value="${esc(s.id)}" ${i === 0 ? 'checked' : ''}><div><b>${esc(s.nome)}</b><span>${esc(s.descricao || '')}</span></div></label>`).join('')}</div>
      </fieldset>
      <p class="erro-form" role="alert"></p>
      <button class="btn btn-acao btn-grande btn-bloco">Continuar</button>
      <button type="button" class="btn btn-texto" id="tentar">Tentar de novo com o Jev</button>
    </form></section>`;
  $('#tentar').onclick = () => onboarding(descricao);
  $('#f-manual').addEventListener('submit', async (e) => {
    e.preventDefault();
    const segmento = e.target.seg.value;
    const btn = e.target.querySelector('button.btn-acao');
    btn.classList.add('carregando'); btn.disabled = true;
    try {
      const r = await api('/api/negocio/manual', { method: 'POST', body: { segmento } });
      revisar(r.config, null);
    } catch (err) {
      // Route missing or failed: build the same config locally from the catalog; PUT will validate it.
      if (err.status === 404 || err.status === 405) return revisar(configDoSegmento(segmento), null);
      $('#f-manual .erro-form').textContent = msgErro(err);
      btn.classList.remove('carregando'); btn.disabled = false;
    }
  });
}

function configDoSegmento(id) {
  const s = S.catalogo.segmentos.find((x) => x.id === id) || {};
  const mods = [...new Set([...(s.modulos_padrao || []), 'encomendas', 'despesas'])];
  return { versao: 1, segmento: id, unidade: s.unidade_padrao || 'unidade', modulos: mods, vocabulario: { produto: 'Produto', venda: 'Venda', cliente: 'Cliente', ...(s.vocab_padrao || {}) }, margem_sugerida: 0.5, duvidas: [] };
}

// Plain-words summary of the Jev answers (never probabilities).
const JEV_ROTULOS = { segmento: 'Ramo', unidade: 'Vende por', vocab_venda: 'Cada venda se chama', vocab_produto: 'O que vende se chama', cobra_sinal: 'Cobra sinal', tem_estoque: 'Tem estoque de produtos prontos', faz_entregas: 'Faz entregas', tem_revendedores: 'Vende por revendedoras', horario_marcado: 'Atende com horário marcado', planos_recorrentes: 'Vende planos ou pacotes', produz: 'Produz o que vende', revende: 'Revende produtos' };
const JEV_VALORES = { sim: 'sim', nao: 'não', duvida: 'não ficou claro' };
function jevEmPalavras(jev) {
  if (!jev || typeof jev !== 'object') return [];
  const out = [];
  for (const [k, rot] of Object.entries(JEV_ROTULOS)) {
    const v = jev[k];
    let r = v && typeof v === 'object' ? v.resposta : v;
    if (r === undefined || r === null || typeof r === 'object') continue;
    if (k === 'segmento') r = S.catalogo.segmentos.find((x) => x.id === r)?.nome || r;
    else if (k === 'unidade') r = S.catalogo.unidades.find((x) => x.id === r)?.nome || r;
    else r = JEV_VALORES[r] || r;
    out.push(`${rot}: ${r}`);
  }
  return out;
}

// Config editor used by "Montamos sua planilha" and by Ajustes.
function formConfig(config, { duvidas = [], jev = null } = {}) {
  const cat = S.catalogo;
  const v = { produto: 'Produto', venda: 'Venda', cliente: 'Cliente', ...(config.vocabulario || {}) };
  const fixos = new Set(['encomendas', 'despesas']);
  const linhasJev = jevEmPalavras(jev);
  return `
  <div class="cartao pilha">
    <h2 class="secao-tit">Seu negócio</h2>
    <div class="resumo-adapt">
      <div class="campo"><label for="cf-seg">Ramo</label><select id="cf-seg" name="segmento">${cat.segmentos.map((s) => `<option value="${esc(s.id)}"${s.id === config.segmento ? ' selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></div>
      <div class="campo"><label for="cf-uni">Você vende por</label><select id="cf-uni" name="unidade">${cat.unidades.map((u) => `<option value="${esc(u.id)}"${u.id === config.unidade ? ' selected' : ''}>${esc(u.nome)}</option>`).join('')}</select></div>
      <div class="campo"><label for="cf-vp">Como você chama o que vende</label><input id="cf-vp" name="produto" value="${esc(v.produto)}" maxlength="30" required></div>
      <div class="campo"><label for="cf-vv">Como você chama cada venda</label><input id="cf-vv" name="venda" value="${esc(v.venda)}" maxlength="30" required></div>
      <div class="campo"><label for="cf-vc">Como você chama quem compra</label><input id="cf-vc" name="cliente" value="${esc(v.cliente)}" maxlength="30" required></div>
      <div class="campo"><label for="cf-mg">Margem de lucro sugerida</label><div class="com-sufixo"><input id="cf-mg" name="margem" inputmode="decimal" value="${Math.round((config.margem_sugerida ?? 0.5) * 100)}"><span>%</span></div></div>
    </div>
  </div>
  ${duvidas.length ? `<div class="cartao pilha"><h2 class="secao-tit">Só mais ${duvidas.length === 1 ? 'uma pergunta' : 'umas perguntas'}</h2>
    ${duvidas.map((d) => `<div class="duvida"><p id="dv-${esc(d.modulo)}">${esc(d.pergunta)}</p>
      <div class="seg" role="group" aria-labelledby="dv-${esc(d.modulo)}"><button type="button" data-duvida="${esc(d.modulo)}" data-v="1" aria-pressed="false">Sim</button><button type="button" data-duvida="${esc(d.modulo)}" data-v="0" aria-pressed="false">Não</button></div></div>`).join('')}
  </div>` : ''}
  <div class="cartao pilha">
    <div><h2 class="secao-tit" style="margin:0">Módulos da sua planilha</h2><p class="suave">Ligue o que faz sentido para você. ${esc(nomeModuloCom('encomendas', v))} e Despesas ficam sempre ligados.</p></div>
    <div class="lista-toggles">${cat.modulos.map((m) => `<label class="toggle"><input type="checkbox" name="mod" value="${esc(m.id)}"${config.modulos.includes(m.id) || fixos.has(m.id) ? ' checked' : ''}${fixos.has(m.id) ? ' disabled' : ''}><div><b>${esc(m.id === 'encomendas' ? nomeModuloCom('encomendas', v) : m.nome)}</b><span>${esc(m.descricao || '')}</span></div></label>`).join('')}</div>
  </div>
  ${linhasJev.length ? `<details class="jev"><summary>Como o Jev entendeu seu negócio</summary><ul>${linhasJev.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></details>` : ''}`;
}
const nomeModuloCom = (id, v) => plural(v.venda);

function ligarFormConfig(form, config) {
  form.querySelector('#cf-seg').addEventListener('change', (e) => {
    const s = S.catalogo.segmentos.find((x) => x.id === e.target.value);
    if (!s) return;
    if (s.unidade_padrao) form.unidade.value = s.unidade_padrao;
    const vp = s.vocab_padrao || {};
    if (vp.produto) form.produto.value = vp.produto;
    if (vp.venda) form.venda.value = vp.venda;
    if (vp.cliente) form.cliente.value = vp.cliente;
  });
  $$('[data-duvida]', form).forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.duvida;
    $$(`[data-duvida="${id}"]`, form).forEach((x) => x.setAttribute('aria-pressed', x === b));
    const t = form.querySelector(`input[name=mod][value="${id}"]`);
    if (t) t.checked = b.dataset.v === '1';
  }));
}

function lerFormConfig(form, config) {
  const marcados = $$('input[name=mod]', form).filter((i) => i.checked).map((i) => i.value);
  const ordem = [...config.modulos.filter((m) => marcados.includes(m)), ...marcados.filter((m) => !config.modulos.includes(m))];
  for (const f of ['encomendas', 'despesas']) if (!ordem.includes(f)) ordem.push(f);
  const mg = parseNum(form.margem.value);
  if (mg === null || mg < 0 || mg >= 100) throw { erro: 'margem', mensagem: 'A margem precisa ser um número entre 0 e 99%.' };
  return {
    ...config,
    segmento: form.segmento.value,
    unidade: form.unidade.value,
    modulos: ordem,
    vocabulario: { produto: form.produto.value.trim() || 'Produto', venda: form.venda.value.trim() || 'Venda', cliente: form.cliente.value.trim() || 'Cliente' },
    margem_sugerida: mg / 100,
    duvidas: [],
  };
}

async function salvarConfig(form, config, btn) {
  const erro = form.querySelector('.erro-form');
  erro.textContent = '';
  let nova;
  try { nova = lerFormConfig(form, config); } catch (e) { erro.textContent = msgErro(e); form.margem.focus(); return false; }
  btn.classList.add('carregando'); btn.disabled = true;
  try {
    const r = await api('/api/negocio', { method: 'PUT', body: { config: nova } });
    S.config = r?.config || nova;
    return true;
  } catch (e) {
    erro.textContent = msgErro(e);
    return false;
  } finally {
    btn.classList.remove('carregando'); btn.disabled = false;
  }
}

function revisar(config, jev) {
  esconderNav();
  const cfg = { ...config, modulos: [...new Set([...(config.modulos || []), 'encomendas', 'despesas'])] };
  main.innerHTML = `<section class="onb">
    <div class="onb-topo"><h1>Montamos sua planilha</h1><p>Confira o que preparamos. Dá para mudar tudo depois em Ajustes.</p></div>
    <form id="f-rev" class="pilha" novalidate>
      ${formConfig(cfg, { duvidas: config.duvidas || [], jev })}
      <p class="erro-form" role="alert"></p>
      <button type="submit" class="btn btn-acao btn-grande btn-bloco">Tudo certo, começar</button>
    </form></section>`;
  const form = $('#f-rev');
  ligarFormConfig(form, cfg);
  scrollTo(0, 0);
  main.focus({ preventScroll: true });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (await salvarConfig(form, cfg, form.querySelector('[type=submit]'))) {
      toast('Planilha pronta! Este é o seu painel.');
      location.hash = 'painel';
      rota();
    }
  });
}

// ---------- ajustes ----------
function renderAjustes() {
  main.innerHTML = `<div class="cabeca"><div><h1>Ajustes</h1><p>Mude os módulos, os nomes ou refaça a adaptação.</p></div></div>
  <div class="ajustes">
    <form id="f-aj" class="pilha" novalidate>
      ${formConfig(S.config)}
      <p class="erro-form" role="alert"></p>
      <div><button type="submit" class="btn btn-acao">Salvar ajustes</button></div>
    </form>
    <div class="cartao"><h2>Mais opções</h2><div class="lista-acoes">
      <button type="button" class="btn btn-sec" id="refazer">${icone('magica')} Refazer a adaptação com o Jev</button>
      <a class="btn btn-sec" href="/api/exportar.xlsx" download>${icone('baixar')} Baixar minha planilha (.xlsx)</a>
      <button type="button" class="btn btn-sec" id="sair">${icone('sair')} Sair da conta</button>
    </div></div>
  </div>`;
  const form = $('#f-aj');
  ligarFormConfig(form, S.config);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (await salvarConfig(form, S.config, form.querySelector('[type=submit]'))) { toast('Ajustes salvos.'); rota(); }
  });
  $('#refazer').onclick = () => onboarding(S.descricao);
  $('#sair').onclick = async () => {
    try { await api('/api/auth/sair', { method: 'POST', semRedirecionar: true }); } catch {}
    location.href = './';
  };
}

// ---------- início ----------
(async function iniciar() {
  try {
    const [eu, cat, neg] = await Promise.all([api('/api/eu'), api('/api/catalogo'), api('/api/negocio')]);
    S.usuario = eu.usuario;
    S.catalogo = cat.catalogo || cat;
    S.config = neg.config;
    S.descricao = neg.descricao || '';
    rota();
  } catch (e) {
    if (e.status === 401) return;
    main.innerHTML = `<div class="vazio"><div class="ilus">${icone('alerta')}</div><h2>Não deu para carregar</h2><p>${esc(msgErro(e))}</p><button class="btn btn-pri" id="recarregar">Tentar de novo</button></div>`;
    $('#recarregar').onclick = () => location.reload();
  }
})();
