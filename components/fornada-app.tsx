"use client";
import { useEffect, useState } from "react";
import {
  CalendarDays,
  ChefHat,
  Cookie,
  ShoppingBasket,
  Wallet,
  Boxes,
  Settings2,
  House,
  RefreshCw,
  Plus,
  Copy,
  LogOut,
  ArrowRight,
  TriangleAlert,
  Menu,
  X,
  CloudCheck,
  CloudOff,
} from "lucide-react";
import type { ChatGPTUser } from "@/app/chatgpt-auth";
import { useKitchen } from "@/hooks/use-kitchen";
import {
  formatBRL as brl,
  formatNumber as num,
  formatDate,
  todayISO,
  newId,
  orderTotal,
  kitchen,
  pending,
  productMetrics,
  finish,
  pricedItem,
  checkOrder,
  validDay,
  baseDoughMetrics,
  type Order,
  type FornadaState as State,
  type Product,
  type Ingredient,
  type OrderStatus,
} from "@/lib/fornada";
import { validate } from "@/lib/validation";
import { OrderEditor, SupplyEditor, RecipeEditor } from "./editors";
import { Field, Metric, Qty, download, Modal } from "./kitchen-ui";
import { Agenda } from "./agenda";
import { Finance, Purchases, Kitchen } from "./operations";
const sections = [
  ["Hoje", House],
  ["Pedidos", CalendarDays],
  ["Produção", ChefHat],
  ["Receitas", Cookie],
  ["Insumos", Boxes],
  ["Compras", ShoppingBasket],
  ["Financeiro", Wallet],
  ["Dados", Settings2],
] as const;
type View = (typeof sections)[number][0];
const labels = {
  pendente: "Pendente",
  em_producao: "Em produção",
  pronto: "Pronto",
  entregue: "Entregue",
  cancelado: "Cancelado",
};
type Editor =
  | { type: "order"; order?: Order; draft?: boolean }
  | { type: "supply"; supply?: Ingredient }
  | { type: "recipe"; product?: Product; base?: boolean };
const sortOrders = (a: Order, b: Order) =>
  Number(["entregue", "cancelado"].includes(a.status)) -
    Number(["entregue", "cancelado"].includes(b.status)) ||
  (a.deliveryDate + (a.time || "23:59")).localeCompare(
    b.deliveryDate + (b.time || "23:59"),
  );
function useTools(s: State | null, open: (editor: Editor) => void) {
  useEffect(() => {
    type Mcp = {
      registerTool: (
        tool: unknown,
        opts: { signal: AbortSignal },
      ) => Promise<void>;
    };
    const m = (document as Document & { modelContext?: Mcp }).modelContext;
    if (!m || !s) return;
    const c = new AbortController();
    const schema = (props: object) => ({
      type: "object",
      properties: props,
      required: Object.keys(props),
      additionalProperties: false,
    });
    const string = { type: "string" };
    async function register() {
      await m!.registerTool(
        {
          name: "get_production_plan",
          title: "Consultar produção",
          description: "Consulta planos por data em AAAA-MM-DD.",
          inputSchema: schema({ date: string }),
          annotations: { readOnlyHint: true },
          execute({ date }: { date: string }) {
            if (!validDay(date)) throw Error("Data inválida");
            return kitchen(s!, date).plan.map((x) => ({
              product: x.product.name,
              batches: x.batches,
              quantity: x.quantity,
            }));
          },
        },
        { signal: c.signal },
      );
      if (c.signal.aborted) return;
      await m!.registerTool(
        {
          name: "create_order",
          title: "Preparar pedido",
          description:
            "Abre um rascunho de pedido para confirmação manual na tela.",
          inputSchema: schema({
            customer: string,
            productId: { type: "string", enum: s!.products.map((p) => p.id) },
            deliveryDate: string,
            quantity: { type: "integer", minimum: 1 },
          }),
          annotations: { readOnlyHint: false },
          execute(data: {
            customer: string;
            productId: string;
            deliveryDate: string;
            quantity: number;
          }) {
            const p = s!.products.find((p) => p.id === data.productId);
            if (!p) throw Error("Produto inválido");
            const order: Order = {
              id: newId("pedido"),
              customer: data.customer,
              deliveryDate: data.deliveryDate,
              items: [{ ...pricedItem(p, s!), quantity: data.quantity }],
              notes: "",
              status: "pendente",
            };
            const reason = checkOrder(order, s!);
            if (reason) throw Error(reason);
            open({ type: "order", order, draft: true });
            return {
              status: "awaiting_confirmation",
              total: orderTotal(order),
            };
          },
        },
        { signal: c.signal },
      );
    }
    void register().catch(() => c.abort());
    return () => c.abort();
  }, [s, open]);
}
export function FornadaApp({
  user,
  demo = false,
}: {
  user: ChatGPTUser | null;
  demo?: boolean;
}) {
  const store = useKitchen(user?.userId ?? "local", demo);
  const s = store.state;
  const [view, setView] = useState<View>("Hoje"),
    [more, toggle] = useState(false);
  const [editor, edit] = useState<Editor | null>(null);
  const [query, search] = useState(""),
    [filter, choose] = useState("Todos"),
    [date, onDate] = useState("");
  const [day, setDay] = useState(todayISO);
  const [error, alertUser] = useState("");
  const [completion, setCompletion] = useState<{
    o: Order;
    next: "pronto" | "entregue";
  } | null>(null);
  const [archived, archive] = useState(false);
  const [undo, setUndo] = useState<State | null>(null);
  useTools(s, edit);
  if (!s)
    return (
      <div className="jk loading">
        <span className="brandmark" />
        <h2>{store.message ?? "Abrindo sua cozinha…"}</h2>
        {store.status === "failed" && (
          <button onClick={store.load}>Tentar novamente</button>
        )}
      </div>
    );
  const data = s;
  const today = todayISO();
  const active = s.orders
    .filter((o) => o.status !== "entregue" && o.status !== "cancelado")
    .sort(sortOrders);
  const late = active.filter((o) => o.deliveryDate < today);
  const due = active.filter((o) => o.deliveryDate === today);
  const todayPlan = kitchen(s, today);
  const batches = todayPlan.plan.reduce((a, i) => a + i.batches, 0);
  const open = s.products.filter((p) => !p.archived);
  const flagged = open.filter((p) => {
    const m = productMetrics(p, s);
    return m.incomplete || m.profit < 0 || m.salePrice > 5 * m.unitCost;
  });
  const conflict = ["draft", "conflict"].includes(store.status);
  function nav(v: View, f = "Todos") {
    setView(v);
    choose(f);
    search("");
    onDate("");
    toggle(false);
    window.scrollTo(0, 0);
  }
  function apply(next: State) {
    store.commit(next);
    setUndo(data);
    edit(null);
    alertUser("");
  }
  function commit(next: State) {
    try {
      apply(next);
    } catch (e) {
      alertUser((e as Error).message);
    }
  }
  function complete(orders: Order[], target: "pronto" | "entregue" = "pronto") {
    if (!orders.length) return;
    const date = orders[0].deliveryDate,
      ids = orders.map((o) => o.id);
    const { run } = kitchen(data, date, ids);
    const unknown = data.ingredients
      .filter((a) => a.stock === null && run.used[a.id])
      .map((a) => a.name);
    const note = unknown.length
      ? " Sem saldo informado, permanecerão sem baixa: " +
        unknown.join(", ") +
        "."
      : "";
    if (
      !confirm(
        "Concluir " +
          orders.length +
          " pedido(s) e baixar os ingredientes com saldo informado?" +
          note,
      )
    )
      return;
    try {
      apply(finish(data, date, ids, target));
    } catch (e) {
      alertUser((e as Error).message);
    }
  }
  function status(o: Order, next: OrderStatus) {
    if (next === o.status) return;
    if (pending(o) && (next === "pronto" || next === "entregue")) {
      setCompletion({ o, next });
      return;
    }
    if (
      next === "cancelado" &&
      !confirm(
        "Cancelar esta encomenda? Confira eventuais devoluções de valores e insumos separadamente.",
      )
    )
      return;
    commit({
      ...data,
      orders: data.orders.map((x) =>
        x.id === o.id ? { ...o, status: next } : x,
      ),
    });
  }
  const lower = query.trim().toLocaleLowerCase();
  const matches = (text: string) => text.toLocaleLowerCase().includes(lower);
  const list = s.orders
    .filter(
      (o) =>
        matches(
          o.customer +
            " " +
            o.notes +
            " " +
            o.items
              .map(
                (i) =>
                  i.name ?? s.products.find((p) => p.id === i.productId)?.name,
              )
              .join(" "),
        ) &&
        (!date || o.deliveryDate === date) &&
        (filter === "Todos" ||
          (filter === "Atrasados"
            ? late.includes(o)
            : labels[o.status] === filter)),
    )
    .sort(sortOrders);
  const dateTitle = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "America/Fortaleza",
  }).format(new Date());
  const synchronized = store.status === "saved";
  const supply = (id: string) =>
    edit({ type: "supply", supply: s.ingredients.find((i) => i.id === id) });
  const recipe = (product: Product) => edit({ type: "recipe", product });
  const editorProps = { s, commit: apply, close: () => edit(null) };
  const orderButton = (
    <button className="primary" onClick={() => edit({ type: "order" })}>
      <Plus />
      Novo pedido
    </button>
  );
  const navButtons = sections.map(([v, Icon]) => (
    <button
      aria-current={view === v ? "page" : undefined}
      key={v}
      onClick={() => nav(v)}
    >
      <Icon />
      {v}
      {v === "Pedidos" && late.length > 0 && <i>{late.length}</i>}
    </button>
  ));
  const top = (
    <div className="between">
      <div>
        <small>{dateTitle}</small>
        <h1>{view === "Hoje" ? "Minha cozinha" : view}</h1>
      </div>
      {view === "Receitas" ? (
        <button className="primary" onClick={() => edit({ type: "recipe" })}>
          <Plus />
          Nova receita
        </button>
      ) : view === "Insumos" ? (
        <button className="primary" onClick={() => edit({ type: "supply" })}>
          <Plus />
          Novo insumo
        </button>
      ) : (
        orderButton
      )}
    </div>
  );
  const orderRow = (o: Order) => (
    <article className="panel" key={o.id}>
      <div className="between">
        <h3>{o.customer}</h3>
        <span className={late.includes(o) ? "tag danger" : "tag"}>
          {late.includes(o) ? "Atrasado · " : ""}
          {labels[o.status]}
        </span>
      </div>
      <small>
        {formatDate(o.deliveryDate)} {o.time && " · " + o.time}
      </small>
      {o.items.map((i) => (
        <div key={i.id} className="between">
          <span>
            {i.quantity} ×{" "}
            {i.name ?? s.products.find((p) => p.id === i.productId)?.name}
          </span>
          <b>{brl(i.unitPrice * i.quantity)}</b>
        </div>
      ))}
      {o.notes && <p className="inset">{o.notes}</p>}
      <div className="line between">
        <b>Total {brl(orderTotal(o))}</b>
        <small>
          {o.paid === undefined
            ? "Conferir pagamento"
            : o.paid >= orderTotal(o)
              ? "Pago"
              : "Saldo " + brl(orderTotal(o) - o.paid)}
        </small>
      </div>
      <div className="row wrap">
        <select
          aria-label={"Status de " + o.customer}
          value={o.status}
          onChange={(e) => status(o, e.target.value as OrderStatus)}
        >
          {(Object.keys(labels) as OrderStatus[])
            .filter(
              (st) => !o.produced || !["pendente", "em_producao"].includes(st),
            )
            .map((k) => (
              <option key={k} value={k}>
                {labels[k]}
              </option>
            ))}
        </select>
        <button onClick={() => edit({ type: "order", order: o })}>
          Editar
        </button>
        <button
          title="Duplicar pedido"
          aria-label="Duplicar pedido"
          onClick={() =>
            edit({
              type: "order",
              draft: true,
              order: {
                ...o,
                id: newId("pedido"),
                deliveryDate: today,
                status: "pendente",
                paid: 0,
                produced: false,
                items: o.items.map((i) => ({
                  ...pricedItem(
                    s.products.find((p) => p.id === i.productId)!,
                    s,
                  ),
                  quantity: i.quantity,
                })),
              },
            })
          }
        >
          <Copy />
        </button>
        {o.status === "cancelado" && !o.produced && !o.paid && (
          <button
            onClick={() => {
              if (confirm("Excluir definitivamente o pedido cancelado?"))
                commit({
                  ...data,
                  orders: data.orders.filter((a) => a.id !== o.id),
                });
            }}
          >
            Excluir
          </button>
        )}
      </div>
    </article>
  );
  const tools = (
    <div className="row save" role="status">
      {synchronized ? (
        <CloudCheck />
      ) : store.status === "saving" ? (
        <RefreshCw />
      ) : (
        <CloudOff />
      )}
      {
        {
          saved: demo ? "Demonstração" : "Sincronizado",
          failed: "Falha ao salvar",
          saving: "Salvando…",
          draft: "Rascunho",
          conflict: "Conflito",
          loading: "Abrindo",
        }[store.status]
      }
      {synchronized && (
        <button
          title={demo ? "Reiniciar demo" : "Atualizar dados"}
          aria-label={demo ? "Reiniciar demo" : "Atualizar dados"}
          onClick={() => {
            setUndo(null);
            void store.load();
          }}
        >
          <RefreshCw />
        </button>
      )}
      {undo && synchronized && (
        <button
          onClick={() => {
            if (confirm("Desfazer a última alteração nesta tela?")) {
              commit(undo);
              setUndo(null);
            }
          }}
        >
          Desfazer
        </button>
      )}
    </div>
  );
  return (
    <div className="jk">
      <aside>
        <div className="brand">
          <span className="brandmark" />
          <div>
            Fornada<small>Produção e custos</small>
          </div>
        </div>
        <nav>{navButtons}</nav>
        <div className="account">
          {tools}
          <small>
            {user?.displayName ?? (demo ? "Dados fictícios" : "Cozinha local")}
          </small>
          {user && (
            <a href="/signout-with-chatgpt?return_to=%2F" target="_top">
              <LogOut />
              Sair
            </a>
          )}
        </div>
      </aside>
      <main>
        <div className="mob between">
          <div className="brand">
            <span className="brandmark" />
            Fornada
          </div>
          {tools}
        </div>
        {demo && (
          <div className="demo-note">
            Demonstração · Dados fictícios. As alterações duram até recarregar
            esta página.
          </div>
        )}
        {top}
        {error && (
          <div className="warning between" role="alert">
            {error}
            <button onClick={() => alertUser("")} aria-label="Fechar aviso">
              <X />
            </button>
          </div>
        )}
        {store.status === "failed" && (
          <div className="warning" role="alert">
            Não sincronizado. Rascunho salvo neste navegador. {store.message}
            <div className="row wrap">
              <button onClick={store.save}>Tentar novamente</button>
              <button onClick={() => download("Fornada-rascunho", s)}>
                Baixar rascunho
              </button>
            </div>
          </div>
        )}
        {conflict ? (
          <article className="panel">
            <h2>
              {store.status === "draft"
                ? "Alteração recuperada"
                : "Há outra versão no servidor"}
            </h2>
            <p>
              Rascunho local com {s.orders.length} pedido(s). Servidor com{" "}
              {store.remote()?.orders.length} pedido(s). Salve uma cópia para
              comparar antes de descartar.
            </p>
            <div className="row wrap">
              <button onClick={() => download("Fornada-rascunho", s)}>
                Baixar rascunho
              </button>
              <button
                onClick={() => download("Fornada-servidor", store.remote())}
              >
                Baixar servidor
              </button>
              {store.status === "draft" && (
                <button className="primary" onClick={() => store.resolve(true)}>
                  Enviar rascunho
                </button>
              )}
              <button
                onClick={() => {
                  if (
                    confirm(
                      "Descartar o rascunho local e abrir a versão do servidor?",
                    )
                  ) {
                    store.resolve(false);
                    setUndo(null);
                  }
                }}
              >
                Usar servidor
              </button>
            </div>
          </article>
        ) : (
          <>
            {late.length > 0 &&
              ["Hoje", "Produção", "Compras"].includes(view) && (
                <button
                  className="warning"
                  onClick={() => nav("Pedidos", "Atrasados")}
                >
                  <TriangleAlert />
                  {late.length}{" "}
                  {late.length === 1 ? "pedido vencido" : "pedidos vencidos"} ·
                  Revisar antes de produzir ou comprar
                  <ArrowRight />
                </button>
              )}
            {view === "Hoje" && (
              <>
                <div className="stats">
                  <Metric
                    name="Para preparar hoje"
                    value={
                      todayPlan.plan.reduce((a, i) => a + i.quantity, 0) +
                      " un."
                    }
                    note={batches + (batches === 1 ? " fornada" : " fornadas")}
                  />
                  <Metric
                    name="Entregas pendentes"
                    value={due.length}
                    note={
                      due.filter((o) => o.status === "pronto").length +
                      " já prontas para sair"
                    }
                  />
                  <Metric
                    name="Vendas do dia"
                    value={brl(
                      s.orders
                        .filter(
                          (o) =>
                            o.deliveryDate === today &&
                            o.status !== "cancelado",
                        )
                        .reduce((n, o) => n + orderTotal(o), 0),
                    )}
                    note="Inclui entregues e em aberto"
                  />
                </div>
                <div className="split">
                  <article className="panel">
                    <div className="between">
                      <h2>Próximas entregas</h2>
                      <button onClick={() => nav("Pedidos")}>
                        Agenda
                        <ArrowRight />
                      </button>
                    </div>
                    {!active.some((o) => o.deliveryDate >= today) && (
                      <div className="empty">
                        <CalendarDays />
                        <h3>Agenda livre</h3>
                        <p>Novas encomendas aparecerão aqui.</p>
                        {orderButton}
                      </div>
                    )}
                    {active
                      .filter((o) => o.deliveryDate >= today)
                      .slice(0, 6)
                      .map((o) => (
                        <button
                          className="line between"
                          key={o.id}
                          onClick={() => edit({ type: "order", order: o })}
                        >
                          <span>
                            {o.customer}
                            <small>
                              {formatDate(o.deliveryDate)} ·{" "}
                              {o.time || labels[o.status]}
                            </small>
                          </span>
                          <b>{brl(orderTotal(o))}</b>
                        </button>
                      ))}
                    <h3>Plano de hoje</h3>
                    {todayPlan.plan.length ? (
                      todayPlan.plan.map((i) => (
                        <div className="line between" key={i.product.id}>
                          <b>{i.product.name}</b>
                          <span>
                            {i.quantity} un. · {i.batches}{" "}
                            {i.batches === 1 ? "fornada" : "fornadas"}
                          </span>
                        </div>
                      ))
                    ) : (
                      <small>Sem produção pendente hoje.</small>
                    )}
                    <button
                      onClick={() => {
                        setDay(today);
                        nav("Produção");
                      }}
                    >
                      <ChefHat />
                      Abrir produção
                    </button>
                  </article>
                  <article className="panel">
                    <div className="between">
                      <h2>Revisar preços</h2>
                      <span className="tag">{flagged.length} fichas</span>
                    </div>
                    <small>
                      Confira o custo e a unidade de venda antes de aceitar
                      pedidos.
                    </small>
                    {flagged.length === 0 && (
                      <p className="good">Nenhum alerta de preço.</p>
                    )}
                    {flagged.map((p) => {
                      const m = productMetrics(p, s);
                      return (
                        <button
                          className="line between"
                          key={p.id}
                          onClick={() => recipe(p)}
                        >
                          <span>
                            {p.name}
                            <small className={m.profit < 0 ? "bad" : ""}>
                              {m.incomplete
                                ? "Ficha pendente"
                                : m.profit < 0
                                  ? "Abaixo do custo"
                                  : "Preço acima de 5× o custo"}
                            </small>
                          </span>
                          <b>{m.incomplete ? "Revisar" : brl(m.salePrice)}</b>
                        </button>
                      );
                    })}
                    <button onClick={() => nav("Receitas")}>
                      Todas as receitas
                      <ArrowRight />
                    </button>
                  </article>
                </div>
              </>
            )}
            {view === "Pedidos" && (
              <>
                <div className="row wrap">
                  <Field label="Buscar" value={query} set={search} />
                  <Field
                    label="Entrega"
                    type="date"
                    value={date}
                    set={onDate}
                  />
                  <label>
                    Filtrar
                    <select
                      value={filter}
                      onChange={(e) => choose(e.target.value)}
                    >
                      {["Todos", "Atrasados", ...Object.values(labels)].map(
                        (k) => (
                          <option key={k}>{k}</option>
                        ),
                      )}
                    </select>
                  </label>
                  <button onClick={() => nav("Pedidos")}>Limpar</button>
                </div>
                <Agenda orders={s.orders} date={date} select={onDate} />
                <div className="cards">{list.map(orderRow)}</div>
                {!list.length && (
                  <p className="empty">Nenhum pedido encontrado.</p>
                )}
              </>
            )}
            {view === "Receitas" && (
              <>
                <div className="between wrap">
                  <button onClick={() => edit({ type: "recipe", base: true })}>
                    <Cookie />
                    Massa base ·{" "}
                    {baseDoughMetrics(s).incomplete
                      ? "Revisar"
                      : brl(baseDoughMetrics(s).batchCost)}
                  </button>
                  <label className="row">
                    <input
                      type="checkbox"
                      checked={archived}
                      onChange={(e) => archive(e.target.checked)}
                    />
                    Incluir arquivadas
                  </label>
                </div>
                <div className="cards">
                  {s.products
                    .filter((p) => archived || !p.archived)
                    .map((p) => {
                      const m = productMetrics(p, s);
                      return (
                        <article className="panel" key={p.id}>
                          <div className="between">
                            <h3>{p.name}</h3>
                            <span
                              className={
                                "tag " +
                                (m.profit < 0 || m.incomplete ? "danger" : "")
                              }
                            >
                              {p.archived
                                ? "Arquivada"
                                : m.incomplete
                                  ? "Pendente"
                                  : num(m.margin) + "%"}
                            </span>
                          </div>
                          <small>
                            {p.yield} un. por receita · {p.unitWeight} g por
                            unidade
                          </small>
                          <div className="three">
                            {[
                              ["Custo", brl(m.unitCost)],
                              ["Venda", brl(m.salePrice)],
                              ["Lucro", brl(m.profit)],
                            ].map(([k, v]) => (
                              <div key={k}>
                                <small>{k}</small>
                                <b
                                  className={
                                    k === "Lucro" && m.profit < 0 ? "bad" : ""
                                  }
                                >
                                  {m.incomplete ? "—" : v}
                                </b>
                              </div>
                            ))}
                          </div>
                          <div className="row">
                            <button onClick={() => recipe(p)}>
                              Editar ficha
                            </button>
                            <button
                              onClick={() =>
                                recipe({
                                  ...p,
                                  id: newId("prod"),
                                  name: p.name + " (cópia)",
                                  archived: false,
                                })
                              }
                            >
                              <Copy />
                              Duplicar
                            </button>
                          </div>
                        </article>
                      );
                    })}
                </div>
              </>
            )}
            {view === "Insumos" && (
              <>
                <Field label="Buscar ingrediente" value={query} set={search} />
                <div className="cards">
                  {s.ingredients
                    .filter((i) => matches(i.name))
                    .map((i) => (
                      <article className="panel" key={i.id}>
                        <div className="between">
                          <h3>{i.name}</h3>
                          <button onClick={() => supply(i.id)}>Editar</button>
                        </div>
                        <small>
                          Embalagem · {brl(i.packagePrice)} /{" "}
                          <Qty i={i} n={i.packageQuantity} />
                        </small>
                        <b>
                          {!i.packageQuantity || !i.packagePrice
                            ? "Falta preencher"
                            : brl(
                                (i.packagePrice / i.packageQuantity) *
                                  (i.unit === "un" ? 1 : 100),
                              ) +
                              (i.unit === "un" ? " / un." : " / 100 " + i.unit)}
                        </b>
                        <div className="line between">
                          <span>Estoque</span>
                          {i.stock === null ? (
                            "Não informado"
                          ) : (
                            <Qty i={i} n={i.stock} />
                          )}
                        </div>
                      </article>
                    ))}
                </div>
              </>
            )}
            <div hidden={view !== "Produção"}>
              <Kitchen
                s={s}
                commit={commit}
                complete={complete}
                day={day}
                setDay={setDay}
              />
            </div>
            {view === "Compras" && (
              <Purchases s={s} commit={commit} edit={supply} />
            )}
            {view === "Financeiro" && <Finance s={s} commit={commit} />}
            {view === "Dados" && (
              <>
                {" "}
                {user && (
                  <div className="mob">
                    <a href="/signout-with-chatgpt?return_to=%2F" target="_top">
                      Sair da conta
                    </a>
                  </div>
                )}{" "}
                {!demo && (
                  <div>
                    <a href="/demo" target="_blank" rel="noopener">
                      Abrir cozinha de demonstração
                      <ArrowRight />
                    </a>
                  </div>
                )}
                <Backup s={s} commit={commit} synced={synchronized} />
              </>
            )}
          </>
        )}
      </main>
      {more && <nav className="mob pop">{navButtons.slice(4)}</nav>}
      <nav className="mob dock">
        {navButtons.slice(0, 4)}
        <button onClick={() => toggle(!more)} aria-expanded={more}>
          {more ? <X /> : <Menu />}Mais
        </button>
      </nav>
      {completion && (
        <Modal
          title="Concluir pedido"
          note="Escolha como tratar o estoque desta encomenda."
          close={() => setCompletion(null)}
        >
          <b>
            {completion.o.customer} · {formatDate(completion.o.deliveryDate)}
          </b>
          <button
            type="button"
            className="primary"
            onClick={() => {
              setCompletion(null);
              complete([completion.o], completion.next);
            }}
          >
            Concluir e baixar insumos
          </button>
          <button
            type="button"
            onClick={() => {
              setCompletion(null);
              commit({
                ...s,
                orders: s.orders.map((o) =>
                  o.id === completion.o.id
                    ? { ...o, status: completion.next }
                    : o,
                ),
              });
            }}
          >
            Já contabilizei o estoque
          </button>
        </Modal>
      )}
      {editor?.type === "order" && (
        <OrderEditor
          {...editorProps}
          initial={editor.order}
          draft={editor.draft}
        />
      )}
      {editor?.type === "supply" && (
        <SupplyEditor {...editorProps} initial={editor.supply} />
      )}
      {editor?.type === "recipe" && (
        <RecipeEditor
          {...editorProps}
          initial={editor.product}
          base={editor.base}
        />
      )}
    </div>
  );
}
function Backup({
  s,
  commit,
  synced,
}: {
  s: State;
  commit: (s: State) => void;
  synced: boolean;
}) {
  const [msg, tell] = useState("");
  const [file, preview] = useState<State | null>(null);
  return (
    <article className="panel">
      <h2>Cópia de segurança</h2>
      <p>
        O arquivo contém clientes, encomendas, custos e estoque. Guarde em local
        privado.
      </p>
      <div>
        <button
          className="primary"
          onClick={() => download("Fornada-" + todayISO(), s)}
        >
          Exportar JSON
        </button>
      </div>
      <hr />
      <h3>Restaurar uma cópia</h3>
      <label>
        Arquivo JSON
        <input
          type="file"
          accept=".json"
          disabled={!synced}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            preview(null);
            tell("");
            if (!f) return;
            try {
              if (f.size > 5000000) throw Error();
              const data = validate(JSON.parse(await f.text()));
              if (!data) throw Error();
              preview(data);
            } catch {
              tell(
                "Arquivo inválido ou incompatível. Nenhuma alteração realizada.",
              );
            }
          }}
        />
      </label>
      {msg && <p className="bad">{msg}</p>}
      {file && (
        <>
          <p>
            {file.orders.length} pedidos · {file.products.length} receitas ·{" "}
            {file.ingredients.length} insumos
          </p>
          <button
            disabled={!synced}
            onClick={() => {
              if (
                confirm(
                  "Substituir toda a cozinha pelos dados do arquivo? Uma cópia do estado anterior será baixada.",
                )
              ) {
                download("Fornada-antes-da-restauracao-" + todayISO(), s);
                commit(file);
                preview(null);
              }
            }}
          >
            Restaurar todos os dados
          </button>
        </>
      )}
      <small>
        Fornada 4 · Cozinha compartilhada entre usuários autorizados
      </small>
    </article>
  );
}
