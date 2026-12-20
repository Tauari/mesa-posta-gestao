// Generic module view: list + form generated from the catalog's `campos`; precificação adds an ingredient editor.
import { api } from './api.js';
import { $, $$, esc, fmtMoeda, fmtNum, fmtData, hoje, parseNum, moedaInput, numInput, toast, confirmar, msgErro } from './ui.js';
import { icone } from './icones.js';
import { S, voc, modCat, temModulo, singular, nomeModulo, novo, minusc } from './estado.js';

const folha = $('#folha');
const cache = {};
const TITULO = ['produto', 'cliente', 'descricao', 'nome', 'item', 'fornecedor', 'vendedor', 'vendedora', 'plano', 'servico'];
const VALOR_FORTE = ['valor_total', 'total', 'valor', 'preco', 'valor_venda'];

// Fields for a module; encomendas also gets the `sinal` module's fields when it is on.
function campos(mod) {
  const cs = [...(modCat(mod)?.campos || [])];
  if (mod === 'encomendas' && temModulo('sinal')) {
    for (const c of modCat('sinal')?.campos || []) if (!cs.some((x) => x.id === c.id)) cs.push(c);
  }
  // computed on the server / shown live, never typed
  return cs.filter((c) => !['falta_receber', 'ingredientes'].includes(c.id));
}

function rotulo(c) {
  const v = voc();
  if (c.id === 'cliente') return v.cliente;
  if (c.id === 'produto') return v.produto;
  return c.rotulo || c.id;
}

const fmtCampo = (c, val) => {
  if (val === null || val === undefined || val === '') return '';
  if (c.tipo === 'moeda') return fmtMoeda(val);
  if (c.tipo === 'data') return fmtData(val);
  if (c.tipo === 'porcentagem') return fmtNum(Number(val) * 100) + '%';
  if (c.tipo === 'numero') return fmtNum(val);
  if (typeof val === 'boolean') return val ? 'Sim' : 'Não';
  return String(val);
};

export async function renderModulo(main, mod) {
  const nome = nomeModulo(mod);
  const sing = singular(mod);
  main.innerHTML = `<div class="cabeca"><div><h1>${esc(nome)}</h1><p>${esc(modCat(mod)?.descricao || '')}</p></div>
    <button type="button" class="btn btn-acao fab" id="novo">${icone('mais_um')} ${esc(novo(sing))}</button></div>
    <div class="barra-ferr"><div class="busca">${icone('busca')}<label for="busca" class="sr-only">Buscar em ${esc(nome)}</label><input id="busca" type="search" placeholder="Buscar…" autocomplete="off"></div></div>
    <div id="lista" aria-live="polite" aria-busy="true"><div class="registros">${'<div class="esqueleto" style="height:130px"></div>'.repeat(3)}</div></div>`;
  $('#novo').onclick = () => abrirForm(mod, null);
  $('#busca').addEventListener('input', () => desenhar(mod));
  try {
    const r = await api(`/api/registros/${mod}`);
    cache[mod] = r.itens || [];
  } catch (e) {
    if (e.status === 401) return;
    $('#lista').innerHTML = `<div class="vazio"><div class="ilus">${icone('alerta')}</div><h2>Não deu para carregar</h2><p>${esc(msgErro(e))}</p></div>`;
    return;
  }
  desenhar(mod);
  if (sessionStorage.getItem('abrirNovo')) { sessionStorage.removeItem('abrirNovo'); abrirForm(mod, null); }
}

function desenhar(mod) {
  const box = $('#lista');
  if (!box) return;
  box.setAttribute('aria-busy', 'false');
  const termo = ($('#busca')?.value || '').trim().toLowerCase();
  const itens = (cache[mod] || []).filter((it) => !termo || JSON.stringify(it.dados).toLowerCase().includes(termo));
  $('#novo').hidden = !cache[mod]?.length;
  if (!cache[mod]?.length) {
    const sing = singular(mod);
    box.innerHTML = `<div class="cartao vazio"><div class="ilus">${icone(mod)}</div><h2>Nada por aqui ainda</h2>
      <p>${mod === 'precificacao' ? `Monte a ficha técnica de um ${esc(minusc(voc().produto))}: a gente calcula o custo e sugere o preço.` : `Cadastre ${feminino1(sing)} ${esc(minusc(sing))} e acompanhe tudo por aqui.`}</p>
      <button class="btn btn-acao" id="novo-vazio">${icone('mais_um')} ${esc(novo(sing))}</button></div>`;
    $('#novo-vazio').onclick = () => abrirForm(mod, null);
    return;
  }
  if (!itens.length) { box.innerHTML = `<p class="vazio-mini">Nada encontrado para “${esc(termo)}”.</p>`; return; }
  box.innerHTML = `<div class="registros">${itens.map((it) => cartao(mod, it)).join('')}</div>`;
  $$('[data-editar]', box).forEach((b) => b.addEventListener('click', () => abrirForm(mod, cache[mod].find((x) => String(x.id) === b.dataset.editar))));
  $$('[data-excluir]', box).forEach((b) => b.addEventListener('click', () => excluir(mod, b.dataset.excluir)));
}
const feminino1 = (w) => (/a$/i.test(w) ? 'a primeira' : 'o primeiro');

function cartao(mod, it) {
  const d = it.dados || {};
  const cs = campos(mod);
  const tit = cs.find((c) => TITULO.includes(c.id) && d[c.id]) || cs.find((c) => c.tipo === 'texto' && d[c.id]);
  const status = cs.find((c) => c.id === 'status');
  const dinheiro = cs.filter((c) => c.tipo === 'moeda' && d[c.id] !== undefined && d[c.id] !== null && d[c.id] !== '');
  const outros = cs.filter((c) => c !== tit && c !== status && c.tipo !== 'moeda' && d[c.id] !== undefined && d[c.id] !== null && d[c.id] !== '').slice(0, 5);
  let valores = dinheiro.map((c) => `<div class="${VALOR_FORTE.includes(c.id) ? 'forte' : ''}"><small>${esc(rotulo(c))}</small><b>${fmtMoeda(d[c.id])}</b></div>`).join('');
  if (mod === 'encomendas' && temModulo('sinal')) {
    const falta = it.calc?.falta_receber ?? Math.max(0, (Number(d.valor_total) || 0) - (Number(d.sinal_recebido) || 0));
    valores += `<div class="${falta > 0 ? 'pendente' : ''}"><small>Falta receber</small><b>${fmtMoeda(falta)}</b></div>`;
  }
  if (mod === 'precificacao' && it.calc) {
    const uni = S.catalogo.unidades.find((u) => u.id === S.config.unidade)?.nome || 'unidade';
    valores = `<div class="forte"><small>Preço por ${esc(uni)}</small><b>${fmtMoeda(it.calc.preco_unidade)}</b></div>
      <div><small>Custo por ${esc(uni)}</small><b>${fmtMoeda(it.calc.custo_unidade)}</b></div><div><small>Lucro</small><b>${fmtMoeda(it.calc.lucro)}</b></div>`;
  }
  const st = status && d.status ? `<span class="etiqueta st-${esc(String(d.status).toLowerCase())}">${esc(d.status)}</span>` : '';
  const titulo = tit ? fmtCampo(tit, d[tit.id]) : singular(mod);
  return `<article class="reg">
    <div class="reg-tit">${esc(titulo)} ${st}</div>
    <div class="reg-acoes"><button class="btn-icone" data-editar="${esc(it.id)}" aria-label="Editar ${esc(titulo)}">${icone('editar')}</button><button class="btn-icone" data-excluir="${esc(it.id)}" aria-label="Excluir ${esc(titulo)}">${icone('lixo')}</button></div>
    ${outros.length ? `<div class="reg-info">${outros.map((c) => `<span>${esc(rotulo(c))}: <b>${esc(fmtCampo(c, d[c.id]))}</b></span>`).join('')}</div>` : ''}
    ${valores ? `<div class="reg-valores">${valores}</div>` : ''}
  </article>`;
}

async function excluir(mod, id) {
  const it = cache[mod].find((x) => String(x.id) === id);
  if (!(await confirmar(`Excluir este registro de ${nomeModulo(mod).toLowerCase()}? Não dá para desfazer.`))) return;
  try {
    await api(`/api/registros/${mod}/${id}`, { method: 'DELETE' });
    cache[mod] = cache[mod].filter((x) => x !== it);
    desenhar(mod);
    toast('Registro excluído.');
  } catch (e) { toast(msgErro(e), 'erro'); }
}

// ---------- formulário ----------
function campoHTML(c, val) {
  const id = 'f-' + c.id;
  const req = c.obrigatorio ? ' required aria-required="true"' : '';
  const lab = `<label for="${id}">${esc(rotulo(c))}${c.obrigatorio ? '' : ' <small>(opcional)</small>'}</label>`;
  let inp;
  switch (c.tipo) {
    case 'moeda': inp = `<div class="com-prefixo"><span>R$</span><input id="${id}" name="${esc(c.id)}" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${esc(moedaInput(val))}"${req}></div>`; break;
    case 'numero': inp = `<input id="${id}" name="${esc(c.id)}" inputmode="decimal" autocomplete="off" value="${esc(numInput(val))}"${req}>`; break;
    case 'porcentagem': inp = `<div class="com-sufixo"><input id="${id}" name="${esc(c.id)}" inputmode="decimal" autocomplete="off" value="${val === null || val === undefined || val === '' ? '' : esc(numInput(Number(val) * 100))}"${req}><span>%</span></div>`; break;
    case 'data': inp = `<input id="${id}" name="${esc(c.id)}" type="date" value="${esc(val || '')}"${req}>`; break;
    case 'opcao': inp = `<select id="${id}" name="${esc(c.id)}"${req}>${c.obrigatorio ? '' : '<option value="">—</option>'}${(c.opcoes || []).map((o) => `<option${String(o) === String(val) ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`; break;
    default: inp = `<input id="${id}" name="${esc(c.id)}" type="${/^(hora|horario)$/.test(c.id) ? 'time' : /telefone|contato/.test(c.id) ? 'tel' : 'text'}" autocomplete="off" value="${esc(val ?? '')}"${req}>`;
  }
  const largo = ['observacao', 'observacoes', 'descricao', 'endereco'].includes(c.id) ? ' largo' : '';
  return `<div class="campo${largo}" data-campo="${esc(c.id)}">${lab}${inp}<p class="erro-campo" id="${id}-erro" hidden></p></div>`;
}

function padroes(mod) {
  const d = {};
  for (const c of campos(mod)) {
    if (c.tipo === 'data' && /pedido|data$|^data/.test(c.id) && !/entrega/.test(c.id)) d[c.id] = hoje();
    if (c.tipo === 'opcao' && c.obrigatorio && c.opcoes?.length) d[c.id] = c.opcoes[0];
  }
  if (mod === 'precificacao') { d.margem = S.config.margem_sugerida ?? 0.5; d.rendimento = ''; d.ingredientes = [{}]; }
  return d;
}

function abrirForm(mod, item) {
  const sing = singular(mod);
  const d = item ? { ...item.dados } : padroes(mod);
  const cs = campos(mod);
  folha.innerHTML = `<form novalidate id="f-reg" style="display:contents">
    <div class="folha-topo"><h2 id="folha-tit">${esc(item ? 'Editar ' + minusc(sing) : novo(sing))}</h2><button type="button" class="btn-icone" data-fechar aria-label="Fechar">${icone('fechar')}</button></div>
    <div class="folha-corpo pilha">
      <div class="grade-campos">${cs.map((c) => campoHTML(c, d[c.id])).join('')}</div>
      ${mod === 'encomendas' && temModulo('sinal') ? '<p class="calc-vivo" id="falta" aria-live="polite"></p>' : ''}
      ${mod === 'precificacao' ? fichaHTML(d) : ''}
      <p class="erro-form" role="alert"></p>
    </div>
    <div class="folha-pe"><button type="button" class="btn btn-sec" data-fechar>Cancelar</button><button type="submit" class="btn btn-acao">Salvar</button></div>
  </form>`;
  const form = $('#f-reg');
  $$('[data-fechar]', folha).forEach((b) => (b.onclick = () => folha.close()));
  // Money fields: show "1.234,56" after leaving the field.
  for (const c of cs.filter((x) => x.tipo === 'moeda')) {
    const i = form.elements[c.id];
    i.addEventListener('blur', () => { const n = parseNum(i.value); if (n !== null) i.value = moedaInput(n); });
  }
  if (mod === 'encomendas' && temModulo('sinal')) {
    const atualiza = () => {
      const t = parseNum(form.elements.valor_total?.value) || 0, s = parseNum(form.elements.sinal_recebido?.value) || 0;
      $('#falta').innerHTML = `Falta receber: <b>${fmtMoeda(Math.max(0, t - s))}</b>`;
    };
    form.addEventListener('input', atualiza);
    atualiza();
  }
  if (mod === 'precificacao') ligarFicha(form);
  form.addEventListener('submit', (e) => { e.preventDefault(); salvar(mod, item, form, cs); });
  folha.showModal();
  form.querySelector('input, select')?.focus();
}

function ler(form, cs) {
  const dados = {};
  let primeiroErro = null;
  for (const c of cs) {
    const el = form.elements[c.id];
    if (!el) continue;
    const bruto = el.value.trim();
    let val = bruto;
    let erro = '';
    if (['moeda', 'numero', 'porcentagem'].includes(c.tipo)) {
      val = parseNum(bruto);
      if (bruto && val === null) erro = 'Digite um número, por exemplo 12,50.';
      else if (val !== null && val < 0) erro = 'Não pode ser negativo.';
      if (c.tipo === 'porcentagem' && val !== null) val = val / 100;
    }
    if (c.obrigatorio && (val === '' || val === null)) erro = 'Preencha este campo.';
    if (val === '') val = null;
    const msg = $(`#f-${CSS.escape(c.id)}-erro`, form);
    msg.hidden = !erro; msg.textContent = erro;
    el.setAttribute('aria-invalid', erro ? 'true' : 'false');
    if (erro) el.setAttribute('aria-describedby', msg.id); else el.removeAttribute('aria-describedby');
    if (erro && !primeiroErro) primeiroErro = el;
    dados[c.id] = val;
  }
  return { dados, primeiroErro };
}

async function salvar(mod, item, form, cs) {
  const { dados, primeiroErro } = ler(form, cs);
  const erroForm = $('.erro-form', form);
  erroForm.textContent = '';
  if (mod === 'precificacao') {
    dados.ingredientes = lerIngredientes(form);
    if (dados.margem !== null && dados.margem >= 1) { erroForm.textContent = 'A margem precisa ser menor que 100%.'; form.elements.margem.focus(); return; }
  }
  if (primeiroErro) { primeiroErro.focus(); erroForm.textContent = 'Confira os campos destacados.'; return; }
  const btn = $('[type=submit]', folha);
  btn.classList.add('carregando'); btn.disabled = true;
  try {
    const r = item
      ? await api(`/api/registros/${mod}/${item.id}`, { method: 'PUT', body: { dados } })
      : await api(`/api/registros/${mod}`, { method: 'POST', body: { dados } });
    const novoItem = r?.item || { ...item, dados };
    cache[mod] = item ? cache[mod].map((x) => (x.id === item.id ? novoItem : x)) : [novoItem, ...(cache[mod] || [])];
    folha.close();
    desenhar(mod);
    toast(item ? 'Alterações salvas.' : 'Cadastrado!');
  } catch (e) {
    erroForm.textContent = msgErro(e);
  } finally {
    btn.classList.remove('carregando'); btn.disabled = false;
  }
}

// ---------- precificação (mirrors server calc.js) ----------
export function calcular(ingredientes, rendimento, margem) {
  const custo = (i) => (i.qtd_embalagem > 0 ? (i.qtd_usada || 0) / i.qtd_embalagem * (i.preco_embalagem || 0) : 0);
  const custo_total = ingredientes.reduce((s, i) => s + custo(i), 0);
  const rend = rendimento > 0 ? rendimento : 0;
  const custo_unidade = rend ? custo_total / rend : 0;
  const ok = margem !== null && margem >= 0 && margem < 1;
  const preco_unidade = ok && rend ? custo_unidade / (1 - margem) : 0;
  const preco_total = preco_unidade * rend;
  return { custo_total, custo_unidade, preco_unidade, preco_total, lucro: preco_total - custo_total, custo };
}

const ingHTML = (i = {}, n) => `<div class="ing" data-ing>
  <div class="campo nome"><label for="in-n${n}">Ingrediente ou custo</label><input id="in-n${n}" data-k="nome" value="${esc(i.nome || '')}" placeholder="Ex.: Leite condensado" autocomplete="off"></div>
  <div class="campo"><label for="in-u${n}">Qtd. usada</label><input id="in-u${n}" data-k="qtd_usada" inputmode="decimal" value="${esc(numInput(i.qtd_usada))}" placeholder="395"></div>
  <div class="campo"><label for="in-un${n}">Unidade</label><input id="in-un${n}" data-k="unidade" value="${esc(i.unidade || '')}" placeholder="g" autocomplete="off"></div>
  <div class="campo"><label for="in-e${n}">Qtd. na embalagem</label><input id="in-e${n}" data-k="qtd_embalagem" inputmode="decimal" value="${esc(numInput(i.qtd_embalagem))}" placeholder="395"></div>
  <div class="campo"><label for="in-p${n}">Preço da embalagem</label><div class="com-prefixo"><span>R$</span><input id="in-p${n}" data-k="preco_embalagem" inputmode="decimal" value="${esc(moedaInput(i.preco_embalagem))}" placeholder="0,00"></div></div>
  <p class="custo">Custo nesta receita <b data-custo>R$ 0,00</b></p>
  <button type="button" class="btn-icone remover" data-remover aria-label="Remover ingrediente">${icone('lixo')}</button>
</div>`;

let nIng = 0;
function fichaHTML(d) {
  const ings = d.ingredientes?.length ? d.ingredientes : [{}];
  return `<fieldset class="pilha"><legend class="secao-tit">Ingredientes e custos</legend>
    <p class="suave" style="margin-top:-8px">Inclua também embalagem, gás/energia e sua hora de trabalho.</p>
    <div class="ings" id="ings">${ings.map((i) => ingHTML(i, nIng++)).join('')}</div>
    <div><button type="button" class="btn btn-sec" id="add-ing">${icone('mais_um')} Adicionar ingrediente</button></div>
  </fieldset>
  <div class="conta" aria-live="polite" id="conta"></div>`;
}

function lerIngredientes(form) {
  return $$('[data-ing]', form).map((row) => {
    const g = (k) => $(`[data-k=${k}]`, row).value.trim();
    return { nome: g('nome'), qtd_usada: parseNum(g('qtd_usada')), unidade: g('unidade'), qtd_embalagem: parseNum(g('qtd_embalagem')), preco_embalagem: parseNum(g('preco_embalagem')) };
  }).filter((i) => i.nome || i.qtd_usada || i.preco_embalagem);
}

function ligarFicha(form) {
  const uni = S.catalogo.unidades.find((u) => u.id === S.config.unidade)?.nome || 'unidade';
  const atualizar = () => {
    const ings = $$('[data-ing]', form).map((row) => {
      const g = (k) => parseNum($(`[data-k=${k}]`, row).value);
      const i = { qtd_usada: g('qtd_usada'), qtd_embalagem: g('qtd_embalagem'), preco_embalagem: g('preco_embalagem') };
      return { row, i };
    });
    const rend = parseNum(form.elements.rendimento?.value);
    const mg = parseNum(form.elements.margem?.value);
    const r = calcular(ings.map((x) => x.i), rend, mg === null ? null : mg / 100);
    for (const { row, i } of ings) $('[data-custo]', row).textContent = fmtMoeda(r.custo(i));
    const margemRuim = mg !== null && (mg >= 100 || mg < 0);
    $('#conta').innerHTML = `<div class="linha"><span>Custo total da receita</span><b>${fmtMoeda(r.custo_total)}</b></div>
      <div class="linha"><span>Custo por ${esc(uni)}</span><b>${rend ? fmtMoeda(r.custo_unidade) : '—'}</b></div>
      <div class="linha"><span>Receita inteira</span><b>${rend && !margemRuim ? fmtMoeda(r.preco_total) : '—'}</b></div>
      <div class="linha"><span>Lucro na receita</span><b>${rend && !margemRuim ? fmtMoeda(r.lucro) : '—'}</b></div>
      <div class="linha total"><span>Preço sugerido por ${esc(uni)}</span><b>${margemRuim ? 'margem inválida' : rend ? fmtMoeda(r.preco_unidade) : 'informe o rendimento'}</b></div>`;
  };
  form.addEventListener('input', atualizar);
  form.addEventListener('click', (e) => {
    const rem = e.target.closest('[data-remover]');
    if (rem) {
      const linhas = $$('[data-ing]', form);
      if (linhas.length > 1) rem.closest('[data-ing]').remove();
      else $$('input', linhas[0]).forEach((i) => (i.value = ''));
      atualizar();
    }
  });
  $('#add-ing').onclick = () => {
    $('#ings').insertAdjacentHTML('beforeend', ingHTML({}, nIng++));
    $('#ings [data-ing]:last-child input').focus();
  };
  atualizar();
}
