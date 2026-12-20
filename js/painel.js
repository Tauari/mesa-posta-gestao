// Painel: KPIs, faturamento × despesas chart, status donut, top produtos, entregas, alertas.
import { api } from './api.js';
import { $, $$, esc, fmtMoeda, fmtMoedaCurta, fmtNum, fmtData, isoLocal, msgErro, debounce } from './ui.js';
import { icone } from './icones.js';
import { S, voc, plural, minusc, novo, feminino, temModulo } from './estado.js';

const per = { preset: 'mes', de: '', ate: '' };
const CORES_STATUS = { Pendente: '#e0a100', Confirmada: '#2f6fca', Entregue: '#1b7a43', Cancelada: '#b3261e' };
let ultimo = null;

function intervalo() {
  const h = new Date();
  if (per.preset === 'mes') return [isoLocal(new Date(h.getFullYear(), h.getMonth(), 1)), isoLocal(new Date(h.getFullYear(), h.getMonth() + 1, 0))];
  if (per.preset === 'passado') return [isoLocal(new Date(h.getFullYear(), h.getMonth() - 1, 1)), isoLocal(new Date(h.getFullYear(), h.getMonth(), 0))];
  if (per.preset === '7') return [isoLocal(new Date(h.getFullYear(), h.getMonth(), h.getDate() - 6)), isoLocal(h)];
  return [per.de, per.ate];
}

export function renderPainel(main) {
  const v = voc();
  const [de, ate] = intervalo();
  if (!per.de) [per.de, per.ate] = [de, ate];
  main.innerHTML = `<div class="cabeca"><div><h1>Olá${S.usuario?.nome ? ', ' + esc(S.usuario.nome.split(' ')[0]) : ''}!</h1><p>Como estão as ${esc(minusc(plural(v.venda)))} no período.</p></div>
    <a class="btn btn-acao" href="#m/encomendas" data-novo>${icone('mais_um')} ${esc(novo(v.venda))}</a></div>
  <div class="periodo">
    <div class="chips" role="group" aria-label="Período">
      ${[['mes', 'Este mês'], ['passado', 'Mês passado'], ['7', 'Últimos 7 dias'], ['custom', 'Personalizado']].map(([id, t]) => `<button type="button" class="chip" data-per="${id}" aria-pressed="${per.preset === id}">${t}</button>`).join('')}
    </div>
    <div class="datas" ${per.preset === 'custom' ? '' : 'hidden'}>
      <div class="campo"><label for="p-de">De</label><input type="date" id="p-de" value="${per.de}"></div>
      <div class="campo"><label for="p-ate">Até</label><input type="date" id="p-ate" value="${per.ate}"></div>
    </div>
  </div>
  <div id="painel-corpo" aria-live="polite" aria-busy="true">${esqueleto()}</div>`;

  $$('[data-per]', main).forEach((b) => b.addEventListener('click', () => {
    per.preset = b.dataset.per;
    if (per.preset !== 'custom') [per.de, per.ate] = intervalo();
    renderPainel(main);
  }));
  const mudouData = () => { per.de = $('#p-de').value; per.ate = $('#p-ate').value; if (per.de && per.ate && per.de <= per.ate) carregar(); };
  $('#p-de').addEventListener('change', mudouData);
  $('#p-ate').addEventListener('change', mudouData);
  // "Nova encomenda" opens the form directly in the module view.
  $('[data-novo]', main).addEventListener('click', () => sessionStorage.setItem('abrirNovo', '1'));
  carregar();

  async function carregar() {
    const corpo = $('#painel-corpo');
    if (!corpo) return;
    corpo.setAttribute('aria-busy', 'true');
    const [a, b] = intervalo();
    try {
      const d = await api(`/api/dashboard?de=${a}&ate=${b}`);
      if (!$('#painel-corpo')) return; // navigated away
      ultimo = d;
      corpo.innerHTML = conteudo(d);
      corpo.setAttribute('aria-busy', 'false');
      desenharGrafico();
      $$('[data-novo]', corpo).forEach((a) => a.addEventListener('click', () => sessionStorage.setItem('abrirNovo', '1')));
    } catch (e) {
      if (e.status === 401) return;
      corpo.innerHTML = `<div class="vazio"><div class="ilus">${icone('alerta')}</div><h2>Não deu para carregar o painel</h2><p>${esc(msgErro(e))}</p><button class="btn btn-pri" id="tentar">Tentar de novo</button></div>`;
      $('#tentar').onclick = carregar;
    }
  }
}

const esqueleto = () => `<div class="kpis">${'<div class="esqueleto" style="height:92px"></div>'.repeat(4)}</div><div class="painel-grade"><div class="esqueleto" style="height:280px"></div><div class="esqueleto" style="height:280px"></div></div>`;

function conteudo(d) {
  const v = voc();
  const k = d.kpis || {};
  const vendas = minusc(plural(v.venda));
  const nada = !k.qtd_vendas && !k.despesas && !(d.serie || []).some((s) => s.faturamento || s.despesas);
  const kpis = `<div class="kpis ${temModulo('sinal') ? 'k6' : 'k4'}">
    <div class="kpi destaque"><span class="kpi-rot">Faturamento</span><span class="kpi-valor">${fmtMoeda(k.faturamento)}</span><span class="kpi-sub">${fmtNum(k.qtd_vendas)} ${esc(k.qtd_vendas === 1 ? minusc(v.venda) : vendas)}</span></div>
    <div class="kpi verde"><span class="kpi-rot">Lucro estimado</span><span class="kpi-valor">${fmtMoeda(k.lucro_estimado)}</span><span class="kpi-sub">faturamento − despesas</span></div>
    ${temModulo('sinal') ? `<div class="kpi"><span class="kpi-rot">Recebido</span><span class="kpi-valor">${fmtMoeda(k.recebido)}</span><span class="kpi-sub">sinais e pagamentos</span></div>
    <div class="kpi alerta"><span class="kpi-rot">A receber</span><span class="kpi-valor">${fmtMoeda(k.a_receber)}</span><span class="kpi-sub">falta pagar</span></div>` : ''}
    <div class="kpi"><span class="kpi-rot">Despesas</span><span class="kpi-valor">${fmtMoeda(k.despesas)}</span><span class="kpi-sub">no período</span></div>
    <div class="kpi"><span class="kpi-rot">Ticket médio</span><span class="kpi-valor">${fmtMoeda(k.ticket_medio)}</span><span class="kpi-sub">por ${esc(minusc(v.venda))}</span></div>
  </div>`;
  if (nada) {
    return kpis + `<div class="cartao vazio"><div class="ilus">${icone('painel')}</div><h2>Seu painel vai ganhar vida aqui</h2>
      <p>Cadastre a primeira ${esc(minusc(v.venda))} e as despesas do mês: o painel mostra faturamento, lucro e o que falta receber.</p>
      <a class="btn btn-acao" href="#m/encomendas" data-novo>${icone('mais_um')} ${esc(novo(v.venda))}</a></div>`;
  }
  return kpis + `<div class="painel-grade">
    <section class="cartao largo grafico" aria-labelledby="t-graf">
      <h2 class="secao-tit" id="t-graf">Faturamento × despesas por dia</h2>
      <div id="grafico"></div>
      <div class="legenda" aria-hidden="true"><span><i style="background:var(--rosa)"></i>Faturamento</span><span><i style="background:#e8c9a8"></i>Despesas</span></div>
      <table class="sr-only"><caption>Faturamento e despesas por dia</caption><thead><tr><th scope="col">Dia</th><th scope="col">Faturamento</th><th scope="col">Despesas</th></tr></thead>
      <tbody>${(d.serie || []).map((s) => `<tr><th scope="row">${fmtData(s.data)}</th><td>${fmtMoeda(s.faturamento)}</td><td>${fmtMoeda(s.despesas)}</td></tr>`).join('')}</tbody></table>
    </section>
    <section class="cartao" aria-labelledby="t-ent">
      <h2 class="secao-tit" id="t-ent">${feminino(v.venda) ? 'Próximas' : 'Próximos'} ${esc(minusc(plural(v.venda)))}</h2>
      ${(d.proximas_entregas || []).length ? `<ul class="lista-simples">${d.proximas_entregas.map((e) => `<li><div class="txt"><b>${esc(e.cliente || '—')}</b><span>${esc(e.produto || '')} · ${fmtData(e.data_entrega)}</span></div>${e.falta_receber > 0 ? `<span class="etiqueta st-pendente num">falta ${fmtMoeda(e.falta_receber)}</span>` : '<span class="etiqueta st-entregue">pago</span>'}</li>`).join('')}</ul>` : `<p class="vazio-mini">Nada marcado para os próximos dias.</p>`}
    </section>
    <section class="cartao" aria-labelledby="t-alert">
      <h2 class="secao-tit" id="t-alert">Avisos</h2>
      ${(d.alertas || []).length ? `<ul class="alertas">${d.alertas.map((a) => `<li class="al-${esc(a.tipo)}">${icone('alerta')}<span>${esc(a.texto)}</span></li>`).join('')}</ul>` : `<p class="vazio-mini">Tudo em dia por aqui. ✓</p>`}
    </section>
    <section class="cartao" aria-labelledby="t-st">
      <h2 class="secao-tit" id="t-st">${esc(plural(v.venda))} por situação</h2>
      ${rosca(d.por_status || {})}
    </section>
    <section class="cartao" aria-labelledby="t-top">
      <h2 class="secao-tit" id="t-top">Mais vendidos</h2>
      ${top(d.top_produtos || [])}
    </section>
  </div>`;
}

function rosca(st) {
  const itens = Object.entries(st).filter(([, n]) => n > 0);
  const total = itens.reduce((s, [, n]) => s + n, 0);
  if (!total) return '<p class="vazio-mini">Sem registros no período.</p>';
  const R = 52, C = 2 * Math.PI * R;
  let acum = 0;
  const arcos = itens.map(([s, n]) => {
    const len = (n / total) * C;
    const el = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${CORES_STATUS[s] || '#999'}" stroke-width="22" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-acum}" transform="rotate(-90 70 70)"/>`;
    acum += len;
    return el;
  }).join('');
  return `<div class="rosca"><svg viewBox="0 0 140 140" role="img" aria-label="${esc(itens.map(([s, n]) => `${s}: ${n}`).join(', '))}">${arcos}
    <text x="70" y="68" text-anchor="middle" font-family="Baloo 2" font-weight="800" font-size="28" fill="#2b2118">${total}</text><text x="70" y="88" text-anchor="middle" font-size="12" fill="#6b5b50">no total</text></svg>
    <ul>${itens.map(([s, n]) => `<li><i style="background:${CORES_STATUS[s] || '#999'}"></i>${esc(s)}<b class="num">${n}</b></li>`).join('')}</ul></div>`;
}

function top(lista) {
  if (!lista.length) return '<p class="vazio-mini">Ainda sem vendas no período.</p>';
  const max = Math.max(...lista.map((p) => p.valor || 0), 1);
  return `<ul class="lista-simples">${lista.slice(0, 5).map((p) => `<li style="display:block"><div style="display:flex;justify-content:space-between;gap:10px"><div class="txt"><b>${esc(p.nome)}</b><span>${fmtNum(p.qtd)} ${esc(S.catalogo.unidades.find((u) => u.id === S.config.unidade)?.nome || 'un.')}</span></div><b class="num">${fmtMoeda(p.valor)}</b></div>
    <div class="barra-top" aria-hidden="true"><i style="width:${Math.max(3, ((p.valor || 0) / max) * 100)}%"></i></div></li>`).join('')}</ul>`;
}

// Bars drawn at the container's real pixel width so text never shrinks on mobile.
function desenharGrafico() {
  const box = $('#grafico');
  if (!box || !ultimo) return;
  const serie = ultimo.serie || [];
  const W = Math.max(280, box.clientWidth), H = 220, m = { t: 10, r: 6, b: 26, l: 56 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const max = Math.max(1, ...serie.map((s) => Math.max(s.faturamento || 0, s.despesas || 0)));
  const passo = Math.pow(10, Math.floor(Math.log10(max)));
  const topo = Math.ceil(max / passo) * passo;
  const n = Math.max(1, serie.length);
  const bw = iw / n;
  const barra = Math.max(1, Math.min(14, bw * 0.36));
  const y = (vl) => m.t + ih - (vl / topo) * ih;
  const linhas = [0, 0.5, 1].map((f) => `<line x1="${m.l}" x2="${W - m.r}" y1="${y(topo * f)}" y2="${y(topo * f)}" stroke="#f0e2d8"/><text x="${m.l - 8}" y="${y(topo * f) + 4}" text-anchor="end">${fmtMoedaCurta(topo * f)}</text>`).join('');
  const cada = Math.ceil(n / Math.max(1, Math.floor(iw / 44)));
  const barras = serie.map((s, i) => {
    const cx = m.l + bw * i + bw / 2;
    const f = s.faturamento || 0, dsp = s.despesas || 0;
    return `<g><title>${fmtData(s.data)}: faturamento ${fmtMoeda(f)}, despesas ${fmtMoeda(dsp)}</title>
      <rect x="${cx - barra - 1}" y="${y(f)}" width="${barra}" height="${Math.max(0, m.t + ih - y(f))}" rx="${Math.min(3, barra / 2)}" fill="#c2185b"/>
      <rect x="${cx + 1}" y="${y(dsp)}" width="${barra}" height="${Math.max(0, m.t + ih - y(dsp))}" rx="${Math.min(3, barra / 2)}" fill="#e8c9a8"/>
      ${i % cada === 0 ? `<text x="${cx}" y="${H - 6}" text-anchor="middle">${String(s.data).slice(8, 10)}/${String(s.data).slice(5, 7)}</text>` : ''}</g>`;
  }).join('');
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true" focusable="false">${linhas}${barras}</svg>`;
}
addEventListener('resize', debounce(desenharGrafico, 200));
