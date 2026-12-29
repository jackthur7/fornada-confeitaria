import {
  pricedItem,
  offsetDay,
  todayISO,
  type FornadaState,
  type Order,
  type Product,
} from "./fornada";
// Fixtures fictícias, sem importação ou cópia do banco operacional.
export function demonstration(): FornadaState {
  const day = todayISO();
  const common = { energyBatchCost: 1.2, laborBatchCost: 6, otherBatchCost: 1 };
  const base = [
    { ingredientId: "farinha", quantity: 250 },
    { ingredientId: "acucar", quantity: 90 },
    { ingredientId: "manteiga", quantity: 130 },
    { ingredientId: "ovo", quantity: 2 },
  ];
  function recipe(
    id: string,
    name: string,
    flavor: string,
    grams: number,
    tart = false,
  ): Product {
    return {
      id,
      name,
      kind: tart ? "torta" : "cookie",
      unitWeight: tart ? 600 : 80,
      yield: tart ? 1 : 9,
      feeRate: 3,
      targetMargin: 45,
      labelUnitCost: 0.1,
      packagingUnitCost: tart ? 4 : 0.4,
      ...common,
      baseDoughGrams: tart ? 380 : 0,
      salePrice: tart ? 65 : 9.5,
      recipe: [
        ...(tart ? [] : base),
        { ingredientId: flavor, quantity: grams },
      ],
    };
  }
  const s: FornadaState = {
    ingredients: [
      ["farinha", "Farinha", 6.5, 1000, 120],
      ["acucar", "Açúcar", 5, 1000, 420],
      ["manteiga", "Manteiga", 13, 200, 200],
      ["ovo", "Ovos", 10, 12, 18],
      ["chocolate", "Chocolate", 44, 1000, 120],
      ["doce", "Doce de leite", 19, 500, 220],
      ["coco", "Coco seco", 8, 100, 320],
      ["creme", "Creme de baunilha", 21, 500, 90],
    ].map(([key, title, price, size, balance]) => ({
      id: String(key),
      name: String(title),
      unit: key === "ovo" ? "un" : "g",
      packagePrice: Number(price),
      packageQuantity: Number(size),
      stock: Number(balance),
    })),
    baseDough: { ...common, name: "Massa base", recipe: base, yieldGrams: 500 },
    products: [
      recipe("classico", "Cookie de chocolate", "chocolate", 150),
      recipe("doce", "Cookie de doce de leite", "doce", 160),
      recipe("coco", "Cookie de coco", "coco", 90),
      recipe("torta", "Torta de baunilha", "creme", 220, true),
    ],
    orders: [],
    expenses: [{ id: "demo-frete", name: "Entrega", amount: 4, day }],
  };
  s.orders = [
    "Clube de leitura",
    "Café da tarde",
    "Pedido da vitrine",
    "Festa da escola",
    "Caixa para presente",
    "Café da equipe",
  ].map((customer, i): Order => ({
    id: "demo-" + i,
    customer,
    deliveryDate: offsetDay(day, [0, 0, 0, 1, -1, 0][i]),
    time: ["11:30", "14:00", "16:15", "10:00", "18:00", "09:15"][i],
    status: i >= 4 ? "entregue" : i === 2 ? "em_producao" : "pendente",
    notes: "",
    paid: [19, 0, 20, 0, 19, 95][i],
    method: "Pix",
    items: [
      {
        ...pricedItem(s.products[[0, 0, 1, 3, 2, 0][i]], s),
        quantity: [4, 5, 12, 2, 2, 10][i],
      },
    ],
  }));
  return s;
}
