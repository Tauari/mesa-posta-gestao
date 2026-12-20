// Shared app state + vocabulary helpers (config.vocabulario drives every label).
export const S = { usuario: null, catalogo: null, config: null, descricao: '' };

export const voc = () => ({ produto: 'Produto', venda: 'Venda', cliente: 'Cliente', ...(S.config?.vocabulario || {}) });

// shortcut: pt-BR gender/plural by word ending; fine for vocab like Encomenda/Atendimento/Pedido, upgrade if odd words show up.
export const feminino = (w) => /(a|ção|gem|dade)$/i.test(String(w).trim());
export const plural = (w) => {
  const s = String(w).trim();
  if (/ção$/i.test(s)) return s.slice(0, -3) + 'ções';
  if (/[aeiou]$/i.test(s)) return s + 's';
  if (/m$/i.test(s)) return s.slice(0, -1) + 'ns';
  if (/[rsz]$/i.test(s)) return s + 'es';
  if (/l$/i.test(s)) return s.slice(0, -1) + 'is';
  return s;
};
export const minusc = (w) => String(w).charAt(0).toLowerCase() + String(w).slice(1);
export const novo = (w) => (feminino(w) ? 'Nova ' : 'Novo ') + minusc(w);

export const modCat = (id) => S.catalogo?.modulos?.find((m) => m.id === id);
export const temModulo = (id) => S.config?.modulos?.includes(id);

// Singular noun per module for "Novo X" buttons and dialog titles.
const SINGULAR = { precificacao: 'Ficha técnica', estoque: 'Item de estoque', despesas: 'Despesa', lista_compras: 'Item da lista', entregas: 'Entrega', comissao: 'Comissão', agenda: 'Horário', assinaturas: 'Plano', fornecedores: 'Fornecedor' };
export const singular = (id) => (id === 'encomendas' ? voc().venda : id === 'clientes' ? voc().cliente : SINGULAR[id] || 'Registro');
export const nomeModulo = (id) => (id === 'encomendas' ? plural(voc().venda) : id === 'clientes' ? plural(voc().cliente) : modCat(id)?.nome || id);
// 'sinal' only adds fields to encomendas, so it has no tab of its own.
export const SEM_ABA = new Set(['sinal']);
