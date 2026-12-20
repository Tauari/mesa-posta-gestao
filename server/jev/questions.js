// ALL Jev wording, options, criteria and thresholds for the Gestão app live here.
// Question ids are for code only (not sent to the model); instructions refer to the state by path.
import { catalogo } from './catalog.js';

export const SIM = 0.7;        // Noul above → yes
export const NAO = 0.3;        // Noul below → no; between → unsettled (duvida)
export const CHOICE_MIN = 0.5; // a Choice's top option is used only at or above this probability

const segmentosReais = catalogo.segmentos.filter((s) => s.id !== 'outro');

export const UNIDADES_CRITERIA = {
  unidade: 'cada produto é vendido por unidade (um bolo, um pote, um perfume, um copo de açaí)',
  fatia: 'vende pedaços ou fatias (fatia de bolo, de torta, de pizza)',
  kg: 'vende por peso, por quilo (frutas, verduras, carnes, bolo por kg, doces a granel)',
  cento: 'vende por cento, de cem em cem (salgadinhos e docinhos de festa)',
  porcao: 'vende porções (porção de petisco, de batata, de frios)',
  marmita: 'vende marmitas ou quentinhas, cada uma uma refeição',
  peca: 'vende peças (roupas, acessórios, peças de artesanato)',
  hora: 'cobra pelo tempo de trabalho, por hora (aulas, bar para eventos, serviços)',
  sessao: 'cobra por sessão ou atendimento (unha, cabelo, sobrancelha, banho e tosa)',
  kit: 'vende kits ou combos montados (kit festa, cesta, caixa presente)',
  litro: 'vende bebidas por litro ou garrafa',
  pacote: 'vende pacotes ou saquinhos fechados (biscoitos, granola, petiscos)',
};

// Optional modules: one Noul each, about the business (common sense may fill in what the text leaves out).
export const NOULS_MODULO = {
  cobra_sinal: {
    instructions: 'Does the business in `descricao_do_negocio` charge part of the price in advance (a deposit, "sinal", half up front) before delivering the order?',
    criteria: {
      true: 'The customer pays a deposit or part of the price when ordering and the rest later.',
      false: 'The customer pays the whole price at once, at purchase or on delivery.',
    },
  },
  tem_estoque: {
    instructions: 'Does the business in `descricao_do_negocio` keep finished products on hand, ready to sell without waiting (pronta entrega)?',
    criteria: {
      true: 'There are finished products stored and ready to sell right away.',
      false: 'Each item is made only after the customer orders it, or the business sells a service.',
    },
  },
  faz_entregas: {
    instructions: 'Does the business in `descricao_do_negocio` deliver orders to the customer\'s address?',
    criteria: {
      true: 'The seller, a motoboy or a delivery app takes the order to the customer.',
      false: 'Customers pick the order up or come to the seller to be served.',
    },
  },
  tem_revendedores: {
    instructions: 'Do other people (revendedoras, vendedores) sell for the business in `descricao_do_negocio` and earn a commission on what they sell?',
    criteria: {
      true: 'The owner has resellers or salespeople under them who are paid a percentage of their sales.',
      false: 'The owner sells directly to the customers.',
    },
  },
  horario_marcado: {
    instructions: 'Do customers of the business in `descricao_do_negocio` book a time slot (horário marcado) to be served?',
    criteria: {
      true: 'Customers schedule an appointment for a service at a set day and time.',
      false: 'Customers order or buy products, with no appointment for a service.',
    },
  },
  planos_recorrentes: {
    instructions: 'Does the business in `descricao_do_negocio` sell recurring plans, subscriptions or prepaid packages?',
    criteria: {
      true: 'Customers pay for a weekly or monthly plan, or for a package of several sessions or deliveries at once.',
      false: 'Each purchase is a separate one-off sale.',
    },
  },
  produz: {
    instructions: 'Does the seller in `descricao_do_negocio` make or prepare the products they sell (cooking, baking, sewing, crafting, assembling)?',
    criteria: {
      true: 'The seller produces what they sell from ingredients or materials.',
      false: 'The seller buys finished goods to resell, or only provides a service.',
    },
  },
  revende: {
    instructions: 'Does the seller in `descricao_do_negocio` buy finished products from a brand, wholesaler or factory to resell them?',
    criteria: {
      true: 'The seller resells ready-made goods bought from someone else.',
      false: 'The seller makes what they sell, or only provides a service.',
    },
  },
};

// What the UI asks when a module's Noul is unsettled.
export const DUVIDAS = {
  sinal: 'Você cobra um sinal (parte do valor adiantado) nas encomendas?',
  estoque: 'Você deixa produtos prontos em estoque para vender na hora?',
  entregas: 'Você faz entregas no endereço do cliente?',
  comissao: 'Você tem revendedoras ou vendedores que ganham comissão?',
  agenda: 'Seus clientes marcam horário para ser atendidos?',
  assinaturas: 'Você vende planos, assinaturas ou pacotes (por exemplo, mensal ou de várias sessões)?',
  precificacao: 'Você quer calcular o custo e o preço dos seus produtos (ficha técnica)?',
  lista_compras: 'Você compra ingredientes ou materiais para produzir o que vende?',
  fornecedores: 'Você compra produtos prontos de fornecedores para revender?',
};

/** The full question set for one adapt call (one request, speculative fan-out). */
export function montarPerguntas() {
  const listaSegmentos = segmentosReais.map((s) => `${s.nome} (${s.descricao})`).join('; ');
  return {
    descreve_negocio: {
      type: 'noul',
      instructions: 'Does `descricao_do_negocio` describe a business that sells products or services?',
      criteria: {
        true: 'The text says what someone sells or what service they provide.',
        false: 'The text is a greeting, random words, or talks about something other than a business.',
      },
    },
    segmento: {
      type: 'choice',
      instructions: 'Which kind of business is described in `descricao_do_negocio`?',
      criteria: Object.fromEntries(segmentosReais.map((s) => [s.id, `${s.nome}: ${s.descricao}`])),
    },
    algum_segmento: {
      type: 'noul',
      instructions: `Is the main thing sold by the business in \`descricao_do_negocio\` one of these kinds: ${listaSegmentos}?`,
      criteria: {
        true: 'What the business mainly sells fits one of the listed kinds.',
        false: 'The business mainly sells something none of the listed kinds covers, such as car repair or accounting services.',
      },
    },
    unidade: {
      type: 'choice',
      instructions: 'In which unit does the business in `descricao_do_negocio` usually sell and price its main products or services?',
      criteria: UNIDADES_CRITERIA,
    },
    vocab_venda: {
      type: 'choice',
      instructions: 'Which word would the seller in `descricao_do_negocio` most naturally use to name one sale to a customer?',
      criteria: {
        Encomenda: 'An order placed in advance and made for a set date, like a cake for a party.',
        Pedido: 'An order for delivery or pickup, often by WhatsApp, an app or from a catalog.',
        Venda: 'A sale of a ready product, in a shop, at a fair or online.',
        Atendimento: 'A service done for the customer, like a nail or hair session.',
      },
    },
    vocab_produto: {
      type: 'choice',
      instructions: 'Which word best names the items the business in `descricao_do_negocio` sells, as a column header in its spreadsheet?',
      criteria: {
        produto: 'Produto: a general word for goods, for mixed or resold items.',
        servico: 'Serviço: the business sells services, not goods.',
        peca: 'Peça: clothes, accessories or handmade pieces.',
        prato: 'Prato: meals and lunch boxes.',
        doce: 'Doce: sweets, cakes and desserts.',
        salgado: 'Salgado: savory snacks like coxinha and esfiha.',
        bebida: 'Bebida: drinks.',
        kit: 'Kit: assembled kits, baskets or gift boxes.',
      },
    },
    ...Object.fromEntries(Object.entries(NOULS_MODULO).map(([id, q]) => [id, { type: 'noul', ...q }])),
  };
}

export const ROTULO_PRODUTO = { produto: 'Produto', servico: 'Serviço', peca: 'Peça', prato: 'Prato', doce: 'Doce', salgado: 'Salgado', bebida: 'Bebida', kit: 'Kit' };
