import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createSeedState,
  finish,
  pricedItem,
  orderMargin,
  checkOrder,
  orderTotal,
  kitchen,
  shoppingNeeds,
  productMetrics,
} from "../lib/fornada.ts";
import { validate } from "../lib/validation.ts";
const date = "2026-12-27";
function make() {
  const s = createSeedState();
  s.ingredients[0].stock = 1000;
  const order = (qty, id, p = s.products[0]) => ({
    id,
    customer: "Demo",
    notes: "",
    status: "pendente",
    deliveryDate: date,
    items: [{ ...pricedItem(p, s), quantity: qty }],
  });
  s.orders = [order(4, "a"), order(5, "b")];
  return { s, order };
}
test("A baixa parcial deixa sobra para o segundo pedido e não repete o consumo", () => {
  const { s } = make(),
    first = finish(s, date, ["a"]);
  assert.equal(first.ingredients[0].stock, 750);
  assert.equal(first.runs[0].extra["cookie-tradicional"], 5);
  assert.equal(shoppingNeeds(first, date).length, 0);
  const all = finish(first, date, ["b"]);
  assert.equal(all.ingredients[0].stock, 750);
  assert.equal(all.runs.at(-1).extra["cookie-tradicional"], 0);
  assert.equal(finish(all, date, ["b"]), all);
  assert.ok(validate(all));
});
test("Estoque insuficiente mantém o pedido e o estoque intactos", () => {
  const { s } = make();
  s.ingredients[0].stock = 15;
  assert.throws(() => finish(s, date, ["a"]), /insuficiente/);
  assert.equal(s.orders[0].status, "pendente");
  assert.equal(s.ingredients[0].stock, 15);
});
test("Sobras não atravessam datas", () => {
  const { s } = make();
  s.orders[1].deliveryDate = "2026-12-28";
  const next = finish(s, date, ["a"]);
  assert.equal(kitchen(next, "2026-12-28").plan[0].batches, 1);
  assert.equal(
    shoppingNeeds(s, "2026-12-28", "2026-12-28").find(
      (i) => i.ingredient.id === "farinha",
    ).required,
    250,
  );
});
test("O resultado de pedidos novos preserva o custo original", () => {
  const { s } = make();
  const m = orderMargin(s.orders[0], s);
  s.ingredients[0].packagePrice = 200;
  s.products[0].feeRate = 10;
  assert.equal(orderMargin(s.orders[0], s), m);
  assert.equal(orderTotal(s.orders[0]), 18.16);
});
test("Receita de torta e massa compartilhada respeitam o rendimento", () => {
  const { s, order } = make();
  const t = s.products.find((p) => p.id === "torta-p");
  t.yield = 2;
  s.orders = [order(2, "t", t)];
  const k = kitchen(s, date);
  assert.equal(k.run.used.recheio, 200);
  assert.equal(k.doughBatches, 1);
  assert.equal(k.run.dough, 200);
});
test("Dados v3 com preço manual ausente continuam válidos", () => {
  const { s } = make();
  s.orders[0].items[0] = {
    id: "old",
    quantity: 2,
    productId: "cookie-tradicional",
    unitPrice: 8,
  };
  assert.ok(validate(JSON.parse(JSON.stringify(s))));
});
test("Validação de calendário, referências e valores", () => {
  const { s } = make();
  for (const v of [
    { deliveryDate: "2026-02-30" },
    { paid: 5000 },
    { items: [] },
    { customer: " " },
  ])
    assert.equal(validate({ ...s, orders: [{ ...s.orders[0], ...v }] }), null);
  for (const v of [
    { productId: "ausente" },
    { quantity: 1.1 },
    { quantity: -1 },
    { unitPrice: 0 },
  ]) {
    const o = { ...s.orders[0], items: [{ ...s.orders[0].items[0], ...v }] };
    assert.ok(checkOrder(o, s));
    assert.equal(validate({ ...s, orders: [o] }), null);
  }
});
test("Ficha zerada não gera encomenda", () => {
  const { s, order } = make();
  const t = s.products.find((p) => p.id === "torta-m");
  assert.ok(checkOrder(order(1, "t", t), s));
  assert.equal(productMetrics(t, s).incomplete, true);
});
test("Compra em embalagens inteiras com estoque conhecido", () => {
  const { s } = make();
  s.ingredients[0].stock = 100;
  s.ingredients[0].packageQuantity = 120;
  const flour = shoppingNeeds(s, date).find(
    (i) => i.ingredient.id === "farinha",
  );
  assert.equal(flour.toBuy, 150);
  assert.equal(flour.packs, 2);
  assert.equal(flour.total, 10);
});

import { demonstration } from "../lib/demo.ts";
test("A demonstração é independente e tem dados válidos", () => {
  const a = demonstration();
  const b = demonstration();
  assert.ok(validate(a));
  a.orders.length = 0;
  assert.equal(b.orders.length, 6);
});
