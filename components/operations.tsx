import { useEffect, useState } from "react";
import {
  formatBRL as brl,
  formatDate,
  formatNumber as num,
  kitchen,
  shoppingNeeds,
  orderTotal,
  orderMargin,
  todayISO,
  offsetDay,
  newId,
  pending,
  type FornadaState as State,
  type Order,
} from "@/lib/fornada";
import { Field, Amount, Metric, Modal, Qty, Summary } from "./kitchen-ui";
import type { Props } from "./editors";
import { Clock, Plus, Check, ShoppingBasket } from "lucide-react";
type Data = { s: State; commit: Props["commit"] };
function Timer() {
  const [minutes, set] = useState(12);
  const [due, until] = useState(0);
  const [left, tick] = useState(0);
  useEffect(() => {
    if (!due) return;
    const t = setInterval(() => {
      const secs = Math.max(0, Math.ceil((due - Date.now()) / 1000));
      tick(secs);
      if (!secs) clearInterval(t);
    }, 500);
    return () => clearInterval(t);
  }, [due]);
  return (
    <div className="row timer">
      <Clock />
      {due ? (
        <>
          <b role="timer">
            {left
              ? Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0")
              : "Tempo esgotado"}
          </b>
          <button onClick={() => until(0)}>Zerar</button>
        </>
      ) : (
        <>
          <Amount
            label="Minutos"
            min={1}
            max={240}
            step="1"
            value={minutes}
            set={set}
          />
          <button
            disabled={!(minutes >= 1 && minutes <= 240)}
            onClick={() => {
              tick(minutes * 60);
              until(Date.now() + minutes * 60000);
            }}
          >
            Iniciar timer
          </button>
        </>
      )}
    </div>
  );
}
export function Kitchen({
  s,
  commit,
  complete,
  day,
  setDay,
}: {
  complete: (orders: Order[]) => void;
  day: string;
  setDay: (d: string) => void;
} & Data) {
  const { plan, orders, grams, doughBatches, run } = kitchen(s, day);
  const [checked, mark] = useState<string[]>([]);
  const all = s.orders.filter(
    (o) => o.deliveryDate === day && o.status !== "cancelado",
  );
  const count = (list: Order[]) =>
    list.reduce((n, o) => n + o.items.reduce((v, i) => v + i.quantity, 0), 0);
  const n = count(orders),
    total = count(all);
  return (
    <>
      <div className="between">
        <Field
          label="Produzir em"
          type="date"
          value={day}
          set={(d) => {
            setDay(d);
            mark([]);
          }}
        />
        <Timer />
      </div>
      <div className="stats">
        <Metric
          name="A preparar"
          value={n + " un."}
          note={orders.length + " pedidos abertos"}
        />
        <Metric
          name="Fornadas"
          value={plan.reduce((v, i) => v + i.batches, 0)}
          note="Agrupadas por sabor"
        />
        <Metric
          name="Concluídas"
          value={total - n + " / " + total}
          note="Unidades prontas ou entregues"
        />
      </div>
      {n > 0 ? (
        <>
          <div className="split">
            <article className="panel">
              <h2>Fichas do dia</h2>
              {plan.map(
                ({ product: p, batches, quantity, surplus, fromStock }) => (
                  <section key={p.id} className="line">
                    <div className="between">
                      <b>{p.name}</b>
                      <strong>{quantity} un.</strong>
                    </div>
                    <small>
                      {batches} {batches === 1 ? "fornada" : "fornadas"} ×{" "}
                      {p.yield} · {fromStock} de sobra anterior · {surplus}{" "}
                      restantes
                    </small>
                    <details>
                      <summary>Ver medidas</summary>
                      {p.kind === "torta" && (
                        <p>Massa base · {num(p.baseDoughGrams * batches)} g</p>
                      )}
                      {p.recipe.map((i) => {
                        const a = s.ingredients.find(
                          (a) => a.id === i.ingredientId,
                        )!;
                        return (
                          <p key={a.id}>
                            {a.name} · <Qty i={a} n={i.quantity * batches} />
                          </p>
                        );
                      })}
                    </details>
                  </section>
                ),
              )}
              {grams > 0 && (
                <div className="inset">
                  Massa base · {num(grams)} g necessários · {doughBatches}{" "}
                  receita(s) nova(s) · sobra de {num(run.dough)} g
                </div>
              )}
              <h3>Entregas</h3>
              {orders.map((o) => (
                <div className="line between" key={o.id}>
                  <span>
                    {o.time || "—"} · {o.customer}
                    <small>{o.notes}</small>
                  </span>
                  {o.status === "pendente" ? (
                    <button
                      onClick={() =>
                        commit({
                          ...s,
                          orders: s.orders.map((x) =>
                            x.id === o.id ? { ...x, status: "em_producao" } : x,
                          ),
                        })
                      }
                    >
                      Iniciar
                    </button>
                  ) : (
                    <b>Em produção</b>
                  )}
                </div>
              ))}
            </article>
            <article className="panel">
              <h2>Separar ingredientes</h2>
              <small>
                Checklist temporário desta tela. Confira antes de baixar o
                estoque.
              </small>
              {s.ingredients
                .filter((i) => run.used[i.id] > 0)
                .map((i) => {
                  const k = i.id + ":" + run.used[i.id];
                  return (
                    <label className="line between" key={k}>
                      <span className="row">
                        <input
                          type="checkbox"
                          checked={checked.includes(k)}
                          onChange={(e) =>
                            mark(
                              e.target.checked
                                ? [...checked, k]
                                : checked.filter((a) => a !== k),
                            )
                          }
                        />
                        {i.name}
                      </span>
                      <b>
                        <Qty i={i} n={run.used[i.id]} />
                      </b>
                    </label>
                  );
                })}
              <button className="primary" onClick={() => complete(orders)}>
                <Check />
                Concluir produção do dia
              </button>
            </article>
          </div>
        </>
      ) : (
        <p className="empty">Nenhuma fornada pendente nesta data.</p>
      )}
      <small>
        Mantenha o app aberto durante a contagem. As sobras são consideradas
        apenas no mesmo dia.
      </small>
    </>
  );
}
export function Purchases({
  s,
  commit,
  edit,
}: { edit: (id: string) => void } & Data) {
  const today = todayISO();
  const [start, from] = useState(today),
    [end, to] = useState(offsetDay(today, 7));
  const valid = start && end && start <= end;
  const list = valid ? shoppingNeeds(s, end, start) : [];
  const cost = list.reduce((a, i) => a + (i.total ?? 0), 0);
  const missing = list.filter((n) => n.total === null);
  return (
    <>
      <div className="row wrap">
        <Field label="De" value={start} type="date" set={from} />
        <Field label="Até" value={end} type="date" set={to} />
      </div>
      {!valid && (
        <div className="warning">Confira o intervalo das compras.</div>
      )}
      <div className="stats">
        <Metric
          name="Custo estimado"
          value={brl(cost)}
          note={
            missing.length
              ? "Parcial · há dados ausentes"
              : "Embalagens inteiras"
          }
        />
        <Metric
          name="Para comprar"
          value={list.filter((i) => i.packs).length}
          note="Insumos com saldo baixo"
        />
        <Metric
          name="A conferir"
          value={missing.length}
          note="Estoque ou custo ausente"
        />
      </div>
      {list.length === 0 && (
        <p className="empty">Nenhuma necessidade calculada no período.</p>
      )}
      <div className="cards">
        {list.map(({ ingredient: i, required, stock, packs, total, toBuy }) => (
          <article className="panel" key={i.id}>
            <div className="between">
              <h3>{i.name}</h3>
              <button onClick={() => edit(i.id)}>Editar</button>
            </div>
            <p>
              Necessário · <Qty i={i} n={required} />
            </p>
            <p>
              Estoque ·{" "}
              {stock === null ? "Não informado" : <Qty i={i} n={stock} />}
            </p>
            <details>
              <summary>Pedidos de origem</summary>
              {s.orders
                .filter(
                  (o) =>
                    pending(o) &&
                    o.deliveryDate >= start &&
                    o.deliveryDate <= end &&
                    o.items.some((item) => {
                      const p = s.products.find(
                        (p) => p.id === item.productId,
                      )!;
                      return [
                        ...p.recipe,
                        ...(p.kind === "torta" ? s.baseDough.recipe : []),
                      ].some((a) => a.ingredientId === i.id);
                    }),
                )
                .map((o) => (
                  <p key={o.id}>
                    {formatDate(o.deliveryDate)} · {o.customer}
                  </p>
                ))}
            </details>
            {toBuy === 0 ? (
              <b className="good">Estoque suficiente</b>
            ) : !packs || total === null ? (
              <b className="bad">Conferir saldo e embalagem</b>
            ) : (
              <>
                <Summary
                  name={packs + " × " + num(i.packageQuantity) + " " + i.unit}
                  n={total}
                />
                <small>
                  Após produção ·{" "}
                  {num((stock ?? 0) + packs * i.packageQuantity - required, 3)}{" "}
                  {i.unit}
                </small>
                <button
                  onClick={() => {
                    if (
                      confirm(
                        "Adicionar " +
                          packs +
                          " pacote(s) de " +
                          i.name +
                          " ao estoque?",
                      )
                    )
                      commit({
                        ...s,
                        ingredients: s.ingredients.map((a) =>
                          a.id === i.id
                            ? {
                                ...i,
                                stock: (stock ?? 0) + packs * i.packageQuantity,
                              }
                            : a,
                        ),
                      });
                  }}
                >
                  <ShoppingBasket />
                  Receber no estoque
                </button>
              </>
            )}
          </article>
        ))}
      </div>
    </>
  );
}
export function Finance({ s, commit }: Data) {
  const today = todayISO();
  const [a, from] = useState(today.slice(0, 7) + "-01"),
    [b, to] = useState(today);
  const [open, set] = useState(false);
  const [cost, patch] = useState({ day: today, name: "", amount: 0 });
  const within = (d: string) => d >= a && d <= b;
  const list = s.orders.filter(
    (o) => o.status !== "cancelado" && within(o.deliveryDate),
  );
  const done = list.filter((o) => o.status === "entregue");
  const sales = done.reduce((v, o) => v + orderTotal(o), 0);
  const costs = done.reduce((v, o) => v + orderTotal(o) - orderMargin(o, s), 0);
  const expenses = (s.expenses ?? []).filter((e) => within(e.day));
  const extra = expenses.reduce((v, e) => v + e.amount, 0);
  const paid = list.reduce((v, o) => v + (o.paid ?? 0), 0);
  const gross = list.reduce((v, o) => v + orderTotal(o), 0);
  const profit = sales - costs - extra;
  const products = new Map<
    string,
    { qty: number; total: number; profit: number }
  >();
  for (const o of done)
    for (const i of o.items) {
      const name = i.name ?? s.products.find((p) => p.id === i.productId)!.name;
      const entry = products.get(name) ?? { qty: 0, total: 0, profit: 0 };
      entry.qty += i.quantity;
      entry.total += i.quantity * i.unitPrice;
      entry.profit += orderMargin({ ...o, items: [i] }, s);
      products.set(name, entry);
    }
  return (
    <>
      <div className="row wrap">
        <Field label="Entregas de" type="date" value={a} set={from} />
        <Field label="Até" type="date" value={b} set={to} />
        <button
          onClick={() => {
            from(today);
            to(today);
          }}
        >
          Hoje
        </button>
        <button
          onClick={() => {
            from(offsetDay(today, -6));
            to(today);
          }}
        >
          7 dias
        </button>
        <button
          onClick={() => {
            from(today.slice(0, 7) + "-01");
            to(today);
          }}
        >
          Este mês
        </button>
      </div>
      {(!a || !b || a > b) && <p className="warning">Revise as datas.</p>}
      <div className="stats">
        <Metric
          name="Vendas entregues"
          value={brl(sales)}
          note={done.length + " pedidos concluídos"}
        />
        <Metric
          name="Resultado estimado"
          value={brl(profit)}
          negative={profit < 0}
          note={
            sales
              ? num((profit / sales) * 100) + "% sobre vendas"
              : "Sem vendas entregues"
          }
        />
        <Metric
          name="A receber"
          value={brl(gross - paid)}
          note={brl(paid) + " registrados como recebidos"}
        />
      </div>
      {list.some(
        (o) =>
          o.paid === undefined || o.items.some((i) => i.cost === undefined),
      ) && (
        <p className="warning">
          Há pedidos antigos sem confirmação de pagamento ou custo histórico. O
          saldo usa somente recebimentos registrados. Custos ausentes são
          estimados pelas fichas atuais.
        </p>
      )}
      <div className="split">
        <article className="panel">
          <h2>Resultado das entregas</h2>
          <Summary name="Vendas" n={sales} />
          <Summary name="Custos proporcionais e taxas" n={-costs} />
          <Summary name="Despesas extras" n={-extra} />
          <hr />
          <Summary name="Resultado" n={profit} />
          <small>
            O resultado não desconta sobras descartadas sem registro. O saldo a
            receber considera todos os pedidos não cancelados pela data prevista
            de entrega.
          </small>
          <h3>Por produto</h3>
          {[...products]
            .sort((a, b) => b[1].qty - a[1].qty)
            .map(([name, r]) => (
              <div className="line" key={name}>
                <b>
                  {r.qty} × {name}
                </b>
                <small>
                  Vendas {brl(r.total)} · Resultado antes de despesas{" "}
                  {brl(r.profit)}
                </small>
              </div>
            ))}
        </article>
        <article className="panel">
          <div className="between">
            <h2>Despesas extras</h2>
            <button onClick={() => set(true)}>
              <Plus />
              Despesa
            </button>
          </div>
          {expenses.map((e) => (
            <div className="line" key={e.id}>
              <Summary name={e.name} n={e.amount} />
              <div className="between">
                <small>{formatDate(e.day)}</small>
                <button
                  onClick={() => {
                    if (confirm("Excluir este lançamento?"))
                      commit({
                        ...s,
                        expenses: s.expenses?.filter((x) => x.id !== e.id),
                      });
                  }}
                >
                  Excluir
                </button>
              </div>
            </div>
          ))}
          <small>
            Inclua apenas custos ainda não considerados nas receitas.
          </small>
          <h3>Recebimentos por pedido</h3>
          {list.map((o) => (
            <div className="line" key={o.id}>
              <b>
                {o.customer} · {o.method || "Sem método"}
              </b>
              <small>
                {o.paid === undefined
                  ? "Pagamento não conferido"
                  : brl(o.paid) + " de " + brl(orderTotal(o))}
              </small>
            </div>
          ))}
        </article>
      </div>
      {open && (
        <Modal
          title="Lançar despesa"
          note="Evite contabilizar duas vezes o custo de ingredientes."
          close={() => set(false)}
          submit={() => {
            commit({
              ...s,
              expenses: [
                ...(s.expenses ?? []),
                { ...cost, id: newId("expense") },
              ],
            });
            set(false);
            patch({ day: today, name: "", amount: 0 });
          }}
        >
          <Field
            label="Descrição"
            required
            value={cost.name}
            set={(name) => patch({ ...cost, name })}
          />
          <Field
            label="Data"
            type="date"
            required
            value={cost.day}
            set={(day) => patch({ ...cost, day })}
          />
          <Amount
            label="Valor (R$)"
            min={0.01}
            value={cost.amount}
            set={(amount) => patch({ ...cost, amount })}
          />
        </Modal>
      )}
    </>
  );
}
