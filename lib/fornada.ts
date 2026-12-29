export type Unit = "g" | "ml" | "un";
export type ProductKind = "cookie" | "torta";
export type OrderStatus =
  "pendente" | "em_producao" | "pronto" | "entregue" | "cancelado";

export type Ingredient = {
  history?: { day: string; price: number; size: number }[];
  id: string;
  name: string;
  unit: Unit;
  packagePrice: number;
  packageQuantity: number;
  stock: number | null;
};

export type RecipeItem = {
  ingredientId: string;
  quantity: number;
};

export type Product = {
  archived?: boolean;
  id: string;
  name: string;
  kind: ProductKind;
  size?: "P" | "M" | "G";
  unitWeight: number;
  yield: number;
  targetMargin: number;
  feeRate: number;
  packagingUnitCost: number;
  labelUnitCost: number;
  energyBatchCost: number;
  laborBatchCost: number;
  otherBatchCost: number;
  salePrice: number | null;
  baseDoughGrams: number;
  recipe: RecipeItem[];
};

export type BaseDough = {
  name: string;
  yieldGrams: number;
  energyBatchCost: number;
  laborBatchCost: number;
  otherBatchCost: number;
  recipe: RecipeItem[];
};

export type OrderItem = {
  name?: string;
  cost?: number;
  fee?: number;
  id: string;
  productId: string;
  quantity: number;
  unitPrice: number;
};

export type Order = {
  time?: string;
  paid?: number;
  method?: string;
  produced?: boolean;
  id: string;
  customer: string;
  deliveryDate: string;
  status: OrderStatus;
  notes: string;
  items: OrderItem[];
};

export type Run = {
  day: string;
  orderIds: string[];
  used: Record<string, number>;
  extra: Record<string, number>;
  dough: number;
};
export type FornadaState = {
  runs?: Run[];
  expenses?: { id: string; day: string; name: string; amount: number }[];
  ingredients: Ingredient[];
  products: Product[];
  baseDough: BaseDough;
  orders: Order[];
};

// Catálogo fictício: receitas, rendimentos e preços abaixo são apenas exemplos.
const cookieBase: RecipeItem[] = [
  { ingredientId: "farinha", quantity: 250 },
  { ingredientId: "acucar", quantity: 100 },
  { ingredientId: "manteiga", quantity: 100 },
  { ingredientId: "ovos", quantity: 1 },
  { ingredientId: "chocolate", quantity: 100 },
];

export function createSeedState(): FornadaState {
  return {
    ingredients: [
      ingredient("farinha", "Farinha de trigo", "g", 5, 1000),
      ingredient("acucar", "Açúcar", "g", 4, 1000),
      ingredient("manteiga", "Manteiga", "g", 10, 200),
      ingredient("ovos", "Ovos", "un", 12, 12),
      ingredient("chocolate", "Chocolate", "g", 40, 1000),
      ingredient("recheio", "Creme de avelã", "g", 30, 500),
    ],
    baseDough: {
      name: "Massa base das tortas",
      yieldGrams: 500,
      energyBatchCost: 0,
      laborBatchCost: 0,
      otherBatchCost: 1,
      recipe: [...cookieBase],
    },
    products: [
      cookieProduct("cookie-tradicional", "Cookie recheado", [
        ...cookieBase,
        { ingredientId: "recheio", quantity: 100 },
      ]),
      cookieProduct("cookie-chocolate", "Cookie de chocolate", [...cookieBase]),
      tartProduct("torta-p", "Torta P", "P", 300, 200),
      tartProduct("torta-m", "Torta M", "M", 0, 0),
    ],
    orders: [],
  };
}

function ingredient(
  id: string,
  name: string,
  unit: Unit,
  packagePrice: number,
  packageQuantity: number,
): Ingredient {
  return { id, name, unit, packagePrice, packageQuantity, stock: null };
}

function cookieProduct(
  id: string,
  name: string,
  recipe: RecipeItem[],
): Product {
  return {
    id,
    name,
    kind: "cookie",
    unitWeight: 100,
    yield: 9,
    targetMargin: 50,
    feeRate: 0,
    packagingUnitCost: 0.1,
    labelUnitCost: 0.1,
    energyBatchCost: 0,
    laborBatchCost: 0,
    otherBatchCost: 1,
    salePrice: null,
    baseDoughGrams: 0,
    recipe,
  };
}

function tartProduct(
  id: string,
  name: string,
  size: "P" | "M" | "G",
  baseDoughGrams: number,
  fillingGrams: number,
): Product {
  return {
    id,
    name,
    kind: "torta",
    size,
    unitWeight: baseDoughGrams + fillingGrams,
    yield: 1,
    targetMargin: 50,
    feeRate: 0,
    packagingUnitCost: 0,
    labelUnitCost: 0,
    energyBatchCost: 0,
    laborBatchCost: 0,
    otherBatchCost: 0,
    salePrice: null,
    baseDoughGrams,
    recipe: [{ ingredientId: "recheio", quantity: fillingGrams }],
  };
}

export function ingredientUnitCost(ingredient: Ingredient): number | null {
  if (ingredient.packagePrice <= 0 || ingredient.packageQuantity <= 0)
    return null;
  return ingredient.packagePrice / ingredient.packageQuantity;
}

export function recipeCost(
  recipe: RecipeItem[],
  ingredients: Ingredient[],
): { cost: number; incomplete: boolean } {
  let cost = 0;
  let incomplete = false;
  for (const item of recipe) {
    const ingredient = ingredients.find(
      (candidate) => candidate.id === item.ingredientId,
    );
    const unitCost = ingredient ? ingredientUnitCost(ingredient) : null;
    if (!ingredient || unitCost === null || item.quantity <= 0) {
      incomplete = true;
      continue;
    }
    cost += unitCost * item.quantity;
  }
  return { cost, incomplete };
}

export function baseDoughMetrics(state: FornadaState) {
  const recipe = recipeCost(state.baseDough.recipe, state.ingredients);
  const batchCost =
    recipe.cost +
    state.baseDough.energyBatchCost +
    state.baseDough.laborBatchCost +
    state.baseDough.otherBatchCost;
  return {
    batchCost,
    costPerGram:
      state.baseDough.yieldGrams > 0
        ? batchCost / state.baseDough.yieldGrams
        : 0,
    incomplete:
      !state.baseDough.recipe.length ||
      recipe.incomplete ||
      state.baseDough.yieldGrams <= 0,
  };
}

export function productMetrics(product: Product, state: FornadaState) {
  const recipe = recipeCost(product.recipe, state.ingredients);
  const dough = baseDoughMetrics(state);
  const ingredientCost =
    product.kind === "torta"
      ? recipe.cost + dough.costPerGram * product.baseDoughGrams
      : recipe.cost;
  const yieldCount = Math.max(product.yield, 1);
  const additionalBatch =
    product.energyBatchCost + product.laborBatchCost + product.otherBatchCost;
  const batchCost =
    ingredientCost +
    additionalBatch +
    (product.packagingUnitCost + product.labelUnitCost) * yieldCount;
  const unitCost = batchCost / yieldCount;
  const remaining =
    10000 -
    Math.round(product.targetMargin * 100) -
    Math.round(product.feeRate * 100);
  const invalidPricing =
    remaining <= 0 || product.targetMargin < 0 || product.feeRate < 0;
  const denominator = remaining / 10000;
  const suggestedPrice = !invalidPricing ? money(unitCost / denominator) : 0;
  const salePrice = money(product.salePrice ?? suggestedPrice);
  const fee = (salePrice * product.feeRate) / 100;
  const profit = salePrice - unitCost - fee;
  const margin = salePrice > 0 ? (profit / salePrice) * 100 : 0;
  const markup = unitCost > 0 ? (profit / unitCost) * 100 : 0;
  const incomplete =
    invalidPricing ||
    !product.recipe.length ||
    recipe.incomplete ||
    !Number.isInteger(product.yield) ||
    product.yield < 1 ||
    (product.kind === "torta" &&
      (dough.incomplete || product.baseDoughGrams <= 0));
  return {
    invalidPricing,
    ingredientCost,
    batchCost,
    unitCost,
    suggestedPrice,
    salePrice,
    fee,
    profit,
    margin,
    markup,
    incomplete,
  };
}

export function todayISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Fortaleza",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function formatBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatNumber(value: number, digits = 1): string {
  return new Intl.NumberFormat("pt-BR", {
    maximumFractionDigits: digits,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatDate(date: string): string {
  if (!date) return "Sem data";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(`${date}T12:00:00Z`));
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export const money = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;
export const orderTotal = (o: Order) =>
  money(o.items.reduce((v, i) => v + money(i.unitPrice) * i.quantity, 0));
export const pending = (o: Order) =>
  o.status === "pendente" || o.status === "em_producao";
export function validDay(s: string) {
  const d = new Date(s + "T12:00:00Z");
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(+d) &&
    d.toISOString().slice(0, 10) === s
  );
}
export function offsetDay(day: string, days: number) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export const readyToSell = (p: Product, s: FornadaState) => {
  const m = productMetrics(p, s);
  return (
    !p.archived && !m.incomplete && m.salePrice > 0 && m.salePrice <= 9999999
  );
};
export function pricedItem(p: Product, s: FornadaState): OrderItem {
  const m = productMetrics(p, s);
  return {
    id: newId("item"),
    productId: p.id,
    name: p.name,
    cost: m.unitCost,
    fee: p.feeRate,
    quantity: 1,
    unitPrice: m.salePrice,
  };
}
export function orderMargin(o: Order, s: FornadaState) {
  return money(
    o.items.reduce((sum, i) => {
      const p = s.products.find((x) => x.id === i.productId)!;
      return (
        sum +
        (i.unitPrice * (1 - (i.fee ?? p.feeRate) / 100) -
          (i.cost ?? productMetrics(p, s).unitCost)) *
          i.quantity
      );
    }, 0),
  );
}
export function checkOrder(o: Order, s: FornadaState) {
  if (!o.customer.trim() || !validDay(o.deliveryDate))
    return "Informe cliente e data válida.";
  if (
    !o.items.length ||
    o.items.some(
      (i) =>
        !Number.isSafeInteger(i.quantity) ||
        i.quantity <= 0 ||
        i.quantity > 100000 ||
        !(i.unitPrice > 0 && i.unitPrice <= 9999999),
    )
  )
    return "Use quantidades inteiras positivas e preços maiores que zero.";
  if ((o.paid ?? 0) > orderTotal(o) || (o.paid ?? 0) < 0)
    return "Confira o valor recebido.";
  for (const i of o.items) {
    const p = s.products.find((p) => p.id === i.productId);
    if (!p || !readyToSell(p, s))
      return (
        "Revise a ficha de " + (p?.name ?? "produto") + " antes de confirmar."
      );
  }
  return "";
}
const roundAmount = (v: number) => Math.round(v * 1e6) / 1e6;
// As sobras só podem ser reaproveitadas na mesma data, nunca em outro dia.
export function kitchen(s: FornadaState, day: string, selected?: string[]) {
  const orders = s.orders.filter(
    (o) =>
      pending(o) &&
      o.deliveryDate === day &&
      (!selected || selected.includes(o.id)),
  );
  const previous = (s.runs ?? []).filter((r) => r.day === day).at(-1);
  const used: Record<string, number> = {},
    extra: Record<string, number> = { ...previous?.extra };
  function add(items: RecipeItem[], scale: number) {
    for (const i of items)
      used[i.ingredientId] = roundAmount(
        (used[i.ingredientId] ?? 0) + i.quantity * scale,
      );
  }
  let grams = 0;
  const plan = s.products.flatMap((product) => {
    const quantity = orders.reduce(
      (n, o) =>
        n +
        o.items.reduce(
          (a, i) => a + (i.productId === product.id ? i.quantity : 0),
          0,
        ),
      0,
    );
    if (!quantity) return [];
    const available = extra[product.id] ?? 0;
    const batches = Math.ceil(
      Math.max(0, quantity - available) / Math.max(1, product.yield),
    );
    extra[product.id] = available + batches * product.yield - quantity;
    add(product.recipe, batches);
    if (product.kind === "torta") grams += product.baseDoughGrams * batches;
    return [
      {
        product,
        quantity,
        batches,
        surplus: extra[product.id],
        fromStock: Math.min(available, quantity),
      },
    ];
  });
  const left = previous?.dough ?? 0;
  const doughBatches = Math.ceil(
    Math.max(0, grams - left) / Math.max(1, s.baseDough.yieldGrams),
  );
  add(s.baseDough.recipe, doughBatches);
  return {
    plan,
    orders,
    grams,
    doughBatches,
    run: {
      day,
      orderIds: orders.map((o) => o.id),
      used,
      extra,
      dough: roundAmount(left + doughBatches * s.baseDough.yieldGrams - grams),
    },
  };
}
export const productionForDate = (s: FornadaState, day: string) =>
  kitchen(s, day).plan;
export function shoppingNeeds(s: FornadaState, end: string, start = "") {
  const days = new Set(
    s.orders
      .filter(
        (o) => pending(o) && o.deliveryDate >= start && o.deliveryDate <= end,
      )
      .map((o) => o.deliveryDate),
  );
  const totals = new Map<string, number>();
  for (const day of days) {
    for (const [id, n] of Object.entries(kitchen(s, day).run.used))
      totals.set(id, roundAmount((totals.get(id) ?? 0) + n));
  }
  return s.ingredients
    .flatMap((ingredient) => {
      const required = totals.get(ingredient.id) ?? 0;
      if (required <= 0) return [];
      const stock = ingredient.stock;
      const toBuy =
        stock === null ? null : Math.max(0, roundAmount(required - stock));
      const packs =
        toBuy === null || !ingredient.packageQuantity
          ? null
          : Math.ceil(toBuy / ingredient.packageQuantity);
      return [
        {
          ingredient,
          required,
          stock,
          toBuy,
          packs,
          total:
            packs === null || !ingredient.packagePrice
              ? null
              : money(packs * ingredient.packagePrice),
        },
      ];
    })
    .sort((a, b) => (b.toBuy ?? b.required) - (a.toBuy ?? a.required));
}
export function finish(
  s: FornadaState,
  day: string,
  ids: string[],
  target: "pronto" | "entregue" = "pronto",
) {
  const { run, plan } = kitchen(s, day, ids);
  if (!run.orderIds.length) return s;
  if (plan.some((e) => productMetrics(e.product, s).incomplete))
    throw Error("Complete as fichas antes de baixar os insumos.");
  const ingredients = s.ingredients.map((i) => {
    const use = run.used[i.id] ?? 0;
    if (!use || i.stock === null) return i;
    if (i.stock < use)
      throw Error(
        "Estoque insuficiente de " + i.name + ". Confira o saldo em Insumos.",
      );
    return { ...i, stock: roundAmount(i.stock - use) };
  });
  return {
    ...s,
    ingredients,
    runs: [...(s.runs ?? []), run],
    orders: s.orders.map((o) =>
      run.orderIds.includes(o.id)
        ? { ...o, status: target, produced: true }
        : o,
    ),
  };
}
