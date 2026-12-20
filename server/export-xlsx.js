import ExcelJS from 'exceljs';
import { catalogo } from './jev/catalog.js';
import { camposDoModulo, moduloComRegistros } from './routes/registros.js';
import { precificar, faltaReceber, STATUS } from './calc.js';

const ROSA = 'FFC2185B', AMARELO = 'FFFFF8E1', VERDE = 'FFE8F5E9';
const BRL = '"R$" #,##0.00';
const FORMATO = { moeda: BRL, data: 'dd/mm/yyyy', porcentagem: '0%' };
const LARGURA = { texto: 24, numero: 10, moeda: 16, data: 14, opcao: 14, porcentagem: 12 };

const pinta = (cell, cor) => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: cor } }; };
const titulo = (ws, texto) => { const c = ws.getCell('A1'); c.value = texto; c.font = { bold: true, size: 14, color: { argb: ROSA } }; };
function cabecalho(row) {
  row.eachCell((c) => {
    pinta(c, ROSA);
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { vertical: 'middle', wrapText: true };
  });
  row.height = 30;
}
const paraData = (s) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) ? new Date(s.slice(0, 10) + 'T00:00:00Z') : s);

export function plural(s) {
  if (!s || /s$/i.test(s) || s.length <= 2) return s;
  if (/ão$/i.test(s)) return s.replace(/ão$/i, 'ões');
  if (/[rz]$/i.test(s)) return s + 'es';
  if (/l$/i.test(s)) return s.replace(/l$/i, 'is');
  return s + 's';
}

function nomeAba(s, usados) {
  const base = String(s).replace(/[\[\]:*?/\\']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 28) || 'Aba';
  let nome = base, i = 2;
  while (usados.has(nome.toLowerCase())) nome = `${base} ${i++}`;
  usados.add(nome.toLowerCase());
  return nome;
}

const ref = (aba, col, r1, r2) => `'${aba}'!${col}${r1}:${col}${r2}`;

// One table sheet: inputs are yellow, `extras` are green formula columns.
function abaTabela(wb, { aba, texto, campos, itens, extras = [], vocab, total }) {
  const ws = wb.addWorksheet(aba, { views: [{ state: 'frozen', ySplit: 2 }] });
  titulo(ws, texto);
  const colunas = [];
  for (const campo of campos) {
    colunas.push({ campo });
    for (const x of extras.filter((e) => e.depoisDe === campo.id)) colunas.push({ extra: x });
  }
  for (const x of extras.filter((e) => !campos.some((c) => c.id === e.depoisDe))) colunas.push({ extra: x });
  const letra = {};
  colunas.forEach((c, i) => { letra[c.campo?.id ?? c.extra.id] = ws.getColumn(i + 1).letter; });

  const rotulo = (c) => (c.id === 'cliente' && vocab.cliente) || (c.id === 'produto' && vocab.produto) || c.rotulo;
  cabecalho(ws.addRow(colunas.map((c) => (c.campo ? rotulo(c.campo) + (c.campo.tipo === 'moeda' ? ' (R$)' : '') : c.extra.rotulo))));
  colunas.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    const tipo = c.campo?.tipo ?? c.extra.tipo;
    col.width = Math.max(LARGURA[tipo] ?? 16, Math.min(30, String(ws.getRow(2).getCell(i + 1).value).length * 0.9));
    if (FORMATO[tipo]) col.numFmt = FORMATO[tipo];
  });

  const ultima = 2 + Math.max(itens.length + 20, 60);
  for (let r = 3; r <= ultima; r++) {
    const d = itens[r - 3]?.dados || {};
    colunas.forEach((c, i) => {
      const cell = ws.getRow(r).getCell(i + 1);
      if (c.campo) {
        if (d[c.campo.id] != null) cell.value = c.campo.tipo === 'data' ? paraData(d[c.campo.id]) : d[c.campo.id];
        pinta(cell, AMARELO);
        if (c.campo.tipo === 'opcao' && c.campo.opcoes?.length) {
          cell.dataValidation = { type: 'list', allowBlank: true, formulae: [`"${c.campo.opcoes.join(',').replace(/"/g, '')}"`] };
        }
      } else {
        cell.value = { formula: c.extra.formula(r, letra), result: itens[r - 3] ? c.extra.result?.(d) : c.extra.vazio };
        pinta(cell, VERDE);
      }
    });
  }
  if (total && letra[total]) {
    const r = ultima + 1, col = letra[total];
    ws.getCell(`A${r}`).value = 'Total';
    ws.getCell(`A${r}`).font = { bold: true };
    const c = ws.getCell(`${col}${r}`);
    c.value = { formula: `SUM(${col}3:${col}${ultima})` };
    c.font = { bold: true };
    pinta(c, VERDE);
  }
  return { ws, letra, ultima };
}

function abaPrecificacao(wb, aba, itens, unidade, produto) {
  const ws = wb.addWorksheet(aba);
  titulo(ws, 'Ficha técnica e precificação — um bloco por produto (copie o bloco para novos produtos)');
  [32, 12, 10, 16, 18, 18].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  const blocos = itens.length ? itens : [{ dados: { produto: '', ingredientes: [], margem: 0.5 } }];
  let r = 3;
  for (const it of blocos) {
    const d = it.dados, calc = precificar(d);
    ws.getCell(`A${r}`).value = `${produto}:`;
    ws.getCell(`A${r}`).font = { bold: true };
    ws.getCell(`B${r}`).value = d.produto || '';
    ws.getCell(`B${r}`).font = { bold: true };
    pinta(ws.getCell(`B${r}`), AMARELO);
    ws.mergeCells(`B${r}:F${r}`);
    ws.getRow(r + 1).values = ['Ingrediente / item', 'Qtd. usada', 'Unidade', 'Qtd. da embalagem', 'Preço da embalagem (R$)', 'Custo no produto (R$)'];
    cabecalho(ws.getRow(r + 1));
    const ings = d.ingredientes || [];
    const ini = r + 2, fim = ini + Math.max(ings.length + 2, 8) - 1;
    for (let x = ini; x <= fim; x++) {
      const g = ings[x - ini];
      const row = ws.getRow(x);
      if (g) row.values = [g.nome, g.qtd_usada, g.unidade, g.qtd_embalagem, g.preco_embalagem];
      for (let c = 1; c <= 5; c++) pinta(row.getCell(c), AMARELO);
      row.getCell(5).numFmt = BRL;
      const f = row.getCell(6);
      f.value = { formula: `IF(OR(B${x}="",D${x}="",E${x}="",D${x}=0),0,B${x}/D${x}*E${x})`, result: g && g.qtd_embalagem ? (g.qtd_usada / g.qtd_embalagem) * g.preco_embalagem : 0 };
      f.numFmt = BRL;
      pinta(f, VERDE);
    }
    const t = fim + 1, rend = t + 1, cu = t + 2, mg = t + 3, pu = t + 4, pt = t + 5, lu = t + 6;
    const linhas = [
      [t, 'Custo total do produto', { formula: `SUM(F${ini}:F${fim})`, result: calc.custo_total }, BRL],
      [rend, `Rendimento (${plural(unidade)})`, d.rendimento ?? null, null, true],
      [cu, `Custo por ${unidade}`, { formula: `IF(B${rend}=0,0,B${t}/B${rend})`, result: calc.custo_unidade }, BRL],
      [mg, 'Margem de lucro desejada', d.margem ?? 0.5, '0%', true],
      [pu, `Preço sugerido por ${unidade}`, { formula: `IF(B${mg}>=1,0,B${cu}/(1-B${mg}))`, result: calc.preco_unidade }, BRL],
      [pt, 'Preço sugerido do lote inteiro', { formula: `B${pu}*B${rend}`, result: calc.preco_total }, BRL],
      [lu, 'Lucro por lote vendido', { formula: `B${pt}-B${t}`, result: calc.lucro }, BRL],
    ];
    for (const [row, rot, val, fmt, entrada] of linhas) {
      ws.getCell(`A${row}`).value = rot;
      ws.getCell(`A${row}`).font = { bold: true };
      const c = ws.getCell(`B${row}`);
      c.value = val;
      if (fmt) c.numFmt = fmt;
      pinta(c, entrada ? AMARELO : VERDE);
    }
    r = lu + 2;
  }
}

/** Builds the workbook adapted to `config`; `registrosDe(modulo)` returns that module's records. */
export function gerarPlanilha(config, registrosDe) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Mesa Posta Gestão';
  wb.calcProperties.fullCalcOnLoad = true;
  const vocab = { produto: 'Produto', venda: 'Venda', cliente: 'Cliente', ...config.vocabulario };
  const unidade = catalogo.unidades.map((u) => (typeof u === 'string' ? { id: u, nome: u } : u)).find((u) => u.id === config.unidade)?.nome || 'unidade';
  const segmento = catalogo.segmentos.find((s) => s.id === config.segmento)?.nome || 'Meu negócio';
  const modInfo = (id) => catalogo.modulos.find((m) => m.id === id) || { id, nome: id, descricao: '' };
  const usados = new Set(['início', 'resumo']);
  const inicio = wb.addWorksheet('Início');
  const abas = {};
  const passos = [];
  const v = (k) => vocab[k].toLowerCase();

  for (const modulo of config.modulos.filter((m) => moduloComRegistros(config, m))) {
    const info = modInfo(modulo);
    const itens = registrosDe(modulo);
    if (modulo === 'precificacao') {
      const aba = nomeAba(info.nome || 'Precificação', usados);
      abaPrecificacao(wb, aba, itens, unidade, vocab.produto);
      passos.push(`Na aba ${aba}, monte a ficha técnica de cada ${v('produto')}: ingredientes/insumos, quantidade usada e preço que você pagou na embalagem. A planilha calcula o custo real, o custo por ${unidade} e o preço sugerido com a margem que você escolher.`);
      continue;
    }
    const campos = camposDoModulo(config, modulo);
    const ids = new Set(campos.map((c) => c.id));
    let extras = [], total = null, texto = info.nome;
    if (modulo === 'encomendas') {
      texto = `Controle de ${plural(v('venda'))}`;
      if (ids.has('valor_total') && ids.has('sinal_recebido')) {
        extras.push({ id: 'falta_receber', rotulo: 'Falta receber (R$)', tipo: 'moeda', depoisDe: 'sinal_recebido', vazio: 0, result: faltaReceber,
          formula: (r, L) => `IF(${L.valor_total}${r}="",0,${L.valor_total}${r}-IF(${L.sinal_recebido}${r}="",0,${L.sinal_recebido}${r}))` });
      }
    }
    if (modulo === 'estoque' && ids.has('quantidade') && ids.has('minimo')) {
      extras.push({ id: 'situacao', rotulo: 'Situação', tipo: 'texto', vazio: '',
        result: (d) => (typeof d.quantidade === 'number' && typeof d.minimo === 'number' && d.quantidade < d.minimo ? 'Repor' : 'OK'),
        formula: (r, L) => `IF(OR(${L.quantidade}${r}="",${L.minimo}${r}=""),"",IF(${L.quantidade}${r}<${L.minimo}${r},"Repor","OK"))` });
    }
    if (modulo === 'despesas') total = 'valor';
    if (modulo === 'lista_compras') total = 'preco_estimado';
    const aba = nomeAba(modulo === 'encomendas' ? plural(vocab.venda) : info.nome, usados);
    abas[modulo] = { aba, ...abaTabela(wb, { aba, texto, campos, itens, extras, vocab, total }) };
    passos.push(modulo === 'encomendas'
      ? `Na aba ${aba}, registre cada ${v('venda')}: ${v('cliente')}, ${v('produto')}, data de entrega, valor${extras.length ? ' e sinal recebido. Ela mostra quanto falta receber' : ''}.`
      : `Na aba ${aba}: ${info.descricao || info.nome}.`);
  }

  // Resumo with live formulas
  const resumo = wb.addWorksheet('Resumo');
  titulo(resumo, `Resumo — ${plural(v('venda'))}`);
  resumo.getColumn(1).width = 44;
  resumo.getColumn(2).width = 18;
  const linhas = [];
  const enc = abas.encomendas;
  const temVendas = !!(enc && enc.letra.valor_total && enc.letra.status);
  if (temVendas) {
    const st = ref(enc.aba, enc.letra.status, 3, enc.ultima);
    const col = (id) => ref(enc.aba, enc.letra[id], 3, enc.ultima);
    linhas.push(['Total vendido (sem cancelamentos)', `SUMIFS(${col('valor_total')},${st},"<>Cancelada",${col('valor_total')},"<>")`, BRL]);
    if (enc.letra.sinal_recebido) linhas.push(['Total já recebido em sinais', `SUMIFS(${col('sinal_recebido')},${st},"<>Cancelada")`, BRL]);
    if (enc.letra.falta_receber) linhas.push(['Total que falta receber', `SUMIFS(${col('falta_receber')},${st},"<>Cancelada",${st},"<>Entregue")`, BRL]);
    for (const s of STATUS) linhas.push([`${plural(vocab.venda)} com status ${s}`, `COUNTIF(${st},"${s}")`, '0']);
  }
  const desp = abas.despesas;
  if (desp?.letra.valor) {
    linhas.push(['Total de despesas', `SUM(${ref(desp.aba, desp.letra.valor, 3, desp.ultima)})`, BRL]);
    if (temVendas) linhas.push(['Lucro estimado (vendas − despesas)', `B3-B${3 + linhas.length - 1}`, BRL]);
  }
  const est = abas.estoque;
  if (est?.letra.situacao) linhas.push(['Itens de estoque para repor', `COUNTIF(${ref(est.aba, est.letra.situacao, 3, est.ultima)},"Repor")`, '0']);
  const lc = abas.lista_compras;
  if (lc?.letra.preco_estimado && lc.letra.comprado) {
    linhas.push(['Lista de compras — falta comprar (R$)', `SUMIFS(${ref(lc.aba, lc.letra.preco_estimado, 3, lc.ultima)},${ref(lc.aba, lc.letra.comprado, 3, lc.ultima)},"<>Sim")`, BRL]);
  }
  linhas.forEach(([rot, f, fmt], i) => {
    const r = 3 + i;
    resumo.getCell(`A${r}`).value = rot;
    resumo.getCell(`A${r}`).font = { bold: true };
    const c = resumo.getCell(`B${r}`);
    c.value = { formula: f };
    c.numFmt = fmt;
    pinta(c, VERDE);
  });
  resumo.getCell(`A${4 + linhas.length}`).value = 'Dica: confira este resumo toda segunda-feira e cobre os sinais que ainda faltam.';
  resumo.getCell(`A${4 + linhas.length}`).font = { italic: true };
  passos.push(`Na aba Resumo, veja quanto entrou, quanto falta receber e quantos registros estão pendentes.`);

  // Início, written last so it can name the other sheets
  inicio.getColumn(1).width = 110;
  const linhasInicio = [
    [`Planilha de ${plural(v('venda'))} — ${segmento}`, { bold: true, size: 16, color: { argb: ROSA } }],
    ['Feita sob medida pelo Mesa Posta Gestão.', { italic: true }],
    [''],
    ['COMO USAR', { bold: true, size: 13, color: { argb: ROSA } }],
    ...passos.map((p, i) => [`${i + 1}. ${p}`]),
    [''],
    ['REGRAS DE OURO', { bold: true, size: 13, color: { argb: ROSA } }],
    ['• Células AMARELAS são para você preencher. Células VERDES calculam sozinhas — não digite nelas.'],
    ['• Atualize o preço dos insumos sempre que for comprar. Preço velho = lucro falso.'],
    ['• Não esqueça de contar embalagem, gás/energia e sua mão de obra na ficha técnica.'],
    ['• Faça uma cópia de segurança da planilha uma vez por mês (Arquivo > Fazer uma cópia / Salvar como).'],
  ];
  linhasInicio.forEach(([t, font], i) => {
    const c = inicio.getCell(`A${i + 1}`);
    c.value = t;
    c.alignment = { wrapText: true, vertical: 'top' };
    if (font) c.font = font;
  });
  return wb;
}
