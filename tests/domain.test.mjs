// Execute com npm test na raiz do Fornada. Usa apenas o catálogo de demonstração.
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const root = process.env.FORNADA_ROOT || process.cwd();
const {
  createSeedState,
  productMetrics,
  productionForDate,
  shoppingNeeds,
  orderTotal,
} = await import(pathToFileURL(resolve(root, "lib/fornada.ts")).href);
const date = "2026-12-27";
function sample() {
  const s = createSeedState();
  const p = s.products.find((p) => p.id === "cookie-tradicional");
  function add(q, status = "pendente", day = date) {
    const id = String(s.orders.length + 1);
    s.orders.push({
      id,
      customer: "Exemplo",
      deliveryDate: day,
      status,
      notes: "",
      items: [{ id, productId: p.id, quantity: q, unitPrice: 8 }],
    });
  }
  const flour = () =>
    shoppingNeeds(s, date).find((n) => n.ingredient.id === "farinha");
  const plan = () => productionForDate(s, date);
  return { s, p, add, flour, plan };
}
test("9 unidades do mesmo sabor cabem em uma fornada", () => {
  const { add, plan, flour } = sample();
  add(9);
  assert.equal(plan()[0].batches, 1);
  assert.equal(flour().required, 250);
});
test("Pedidos 4 + 5 no mesmo dia usam apenas uma fornada também em Compras", () => {
  const { add, plan, flour } = sample();
  add(4);
  add(5);
  assert.equal(plan()[0].batches, 1);
  assert.equal(flour().required, 250);
});
test("10 unidades precisam de duas fornadas", () => {
  const { add, plan, flour } = sample();
  add(10);
  assert.equal(plan()[0].batches, 2);
  assert.equal(flour().required, 500);
});
test("Entregues, cancelados e futuros ficam fora da demanda até hoje", () => {
  const { add, plan, flour } = sample();
  add(9, "entregue");
  add(9, "cancelado");
  add(9, "pendente", "2026-12-28");
  assert.equal(plan().length, 0);
  assert.equal(flour(), undefined);
});
test("Pedido pronto não é trabalho a produzir", () => {
  const { add, plan } = sample();
  add(9, "pronto");
  assert.equal(plan().length, 0);
});
test("Pedido pronto não gera nova compra de matéria-prima", () => {
  const { add, flour } = sample();
  add(9, "pronto");
  assert.equal(flour(), undefined);
});
test("Estoque desconhecido é diferente de estoque zerado", () => {
  const { s, add, flour } = sample();
  add(4);
  assert.equal(flour().toBuy, null);
  s.ingredients.find((i) => i.id === "farinha").stock = 0;
  assert.equal(flour().toBuy, 250);
});
test("Preço sugerido aplicado ao pedido fecha pelo valor unitário em centavos", () => {
  const { s, p, add } = sample();
  add(9);
  const price = productMetrics(p, s).salePrice;
  s.orders[0].items[0].unitPrice = price;
  assert.equal(
    Math.round(100 * orderTotal(s.orders[0])),
    9 * Math.round(price * 100),
  );
});
test("Cadastro de cookie vazio é incompleto", () => {
  const { s, p } = sample();
  assert.equal(productMetrics({ ...p, recipe: [] }, s).incomplete, true);
});
for (const [targetMargin, feeRate] of [
  [90, 10],
  [95, 5],
  [90, 15],
]) {
  test(
    "Margem " +
      targetMargin +
      "% e taxa " +
      feeRate +
      "% devem impedir sugestão válida",
    () => {
      const { s, p } = sample();
      const m = productMetrics({ ...p, targetMargin, feeRate }, s);
      assert.ok(
        m.incomplete || m.suggestedPrice == null || m.invalidPricing === true,
        "Sugestão indevida de R$ " + m.suggestedPrice,
      );
    },
  );
}
