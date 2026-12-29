import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  formatBRL as brl,
  formatNumber as num,
  todayISO,
  newId,
  productMetrics,
  baseDoughMetrics,
  readyToSell,
  pricedItem,
  checkOrder,
  orderTotal,
  money,
  pending,
  type Order,
  type Ingredient,
  type FornadaState as State,
  type Product,
  type RecipeItem,
} from "@/lib/fornada";
import { Modal, Field, Amount, optionalAmount, Summary } from "./kitchen-ui";
export type Props = { s: State; close: () => void; commit: (s: State) => void };
export function OrderEditor({
  s,
  close,
  commit,
  initial,
  draft,
}: { initial?: Order; draft?: boolean } & Props) {
  const options = s.products.filter((p) => readyToSell(p, s));
  const [o, set] = useState<Order>(
    () =>
      initial ?? {
        id: newId("pedido"),
        deliveryDate: todayISO(),
        customer: "",
        notes: "",
        status: "pendente",
        items: options.length ? [pricedItem(options[0], s)] : [],
      },
  );
  const patch = (v: Partial<Order>) => set({ ...o, ...v });
  const editable = pending(o);
  const sum = orderTotal(o);
  const suspicious = o.items.some((i) => {
    const p = s.products.find((p) => p.id === i.productId)!;
    const cost = i.cost ?? productMetrics(p, s).unitCost;
    return (
      i.unitPrice * (1 - (i.fee ?? p.feeRate) / 100) < cost ||
      i.unitPrice > cost * 5
    );
  });
  function submit() {
    if (editable) {
      const error = checkOrder(o, s);
      if (error) throw Error(error);
      if (
        suspicious &&
        !confirm(
          "Há preço abaixo do custo ou superior a cinco vezes o custo. Confirmar valores por unidade?",
        )
      )
        return;
    }
    const order = {
      ...o,
      paid: money(o.paid ?? 0),
      items: o.items.map((i) => {
        if (!editable) return i;
        const p = s.products.find((p) => p.id === i.productId)!;
        return { ...pricedItem(p, s), ...i, unitPrice: money(i.unitPrice) };
      }),
    };
    commit({
      ...s,
      orders:
        initial && !draft
          ? s.orders.map((x) => (x.id === o.id ? order : x))
          : [...s.orders, order],
    });
  }
  return (
    <Modal
      title={initial && !draft ? "Editar pedido" : "Novo pedido"}
      note={
        editable
          ? "Preços em reais por unidade. A data define o dia de produção."
          : "Produção encerrada. Os itens e os custos foram preservados."
      }
      close={close}
      submit={submit}
      action={initial && !draft ? "Salvar pedido" : "Adicionar pedido"}
    >
      <Field
        label="Cliente"
        required
        value={o.customer}
        set={(customer) => patch({ customer })}
      />
      <div className="grid2">
        {editable ? (
          <Field
            label="Entrega"
            required
            type="date"
            value={o.deliveryDate}
            set={(deliveryDate) => patch({ deliveryDate })}
          />
        ) : (
          <span>{o.deliveryDate}</span>
        )}
        <Field
          label="Horário"
          type="time"
          value={o.time ?? ""}
          set={(time) => patch({ time })}
        />
      </div>
      {o.items.map((item, j) => {
        const update = (v: Partial<typeof item>) =>
          patch({
            items: o.items.map((i) => (i.id === item.id ? { ...i, ...v } : i)),
          });
        const current = s.products.find((p) => p.id === item.productId)!;
        if (!editable)
          return (
            <Summary
              key={item.id}
              name={item.quantity + " × " + (item.name ?? current.name)}
              n={item.quantity * item.unitPrice}
            />
          );
        return (
          <section key={item.id} className="inset">
            <div className="row">
              <label className="grow">
                Produto {j + 1}
                <select
                  value={item.productId}
                  onChange={(e) =>
                    update({
                      ...pricedItem(
                        options.find((p) => p.id === e.target.value)!,
                        s,
                      ),
                      quantity: item.quantity,
                    })
                  }
                >
                  {!options.includes(current) && (
                    <option value={current.id}>{current.name} · revisar</option>
                  )}
                  {options.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                aria-label="Remover item"
                onClick={() =>
                  patch({ items: o.items.filter((i) => i.id !== item.id) })
                }
              >
                <Trash2 />
              </button>
            </div>
            <div className="grid2">
              <Amount
                label="Quantidade"
                step="1"
                min={1}
                max={100000}
                value={item.quantity}
                set={(quantity) => update({ quantity })}
              />
              <Amount
                label="R$ por unidade"
                min={0.01}
                value={item.unitPrice}
                set={(unitPrice) => update({ unitPrice })}
              />
            </div>
            <small>
              {brl(item.unitPrice)} por unidade ·{" "}
              {brl(item.unitPrice * current.yield)} por receita de{" "}
              {current.yield}
            </small>
          </section>
        );
      })}
      {editable && (
        <>
          <button
            type="button"
            disabled={!options.length}
            onClick={() =>
              patch({ items: [...o.items, pricedItem(options[0], s)] })
            }
          >
            <Plus />
            Adicionar item
          </button>
          {options.length !== s.products.filter((p) => !p.archived).length && (
            <small>
              Produtos com ficha incompleta ou sem preço ficam indisponíveis.
            </small>
          )}
          {suspicious && (
            <div className="warning">
              Confira a unidade de venda. Há preço abaixo do custo ou acima de
              cinco vezes o custo.
            </div>
          )}
        </>
      )}
      <Summary name="Total do pedido" n={sum} />
      <div className="grid2">
        <Amount
          label="Já recebido (R$)"
          max={sum}
          value={o.paid ?? 0}
          set={(paid) => patch({ paid })}
        />
        <label>
          Pagamento
          <select
            value={o.method ?? ""}
            onChange={(e) => patch({ method: e.target.value })}
          >
            <option value="">A definir</option>
            {["Pix", "Dinheiro", "Crédito", "Débito", "Outro"].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
      </div>
      <Summary name="Saldo a receber" n={sum - (o.paid ?? 0)} />
      <label>
        Observações
        <textarea
          maxLength={4000}
          value={o.notes}
          onChange={(e) => patch({ notes: e.target.value })}
        />
      </label>
    </Modal>
  );
}
export function SupplyEditor({
  s,
  close,
  commit,
  initial,
}: { initial?: Ingredient } & Props) {
  const [i, set] = useState<Ingredient>(
    () =>
      initial ?? {
        id: newId("ing"),
        name: "",
        unit: "g",
        packagePrice: 0,
        packageQuantity: 0,
        stock: null,
      },
  );
  const [scale, change] = useState(1);
  const patch = (v: Partial<Ingredient>) => set({ ...i, ...v });
  const inUse = [...s.products, s.baseDough].some((p) =>
    p.recipe.some((a) => a.ingredientId === i.id),
  );
  const unit = scale === 1 ? i.unit : i.unit === "g" ? "kg" : "L";
  function submit() {
    if (!i.name.trim()) throw Error("Preencha o ingrediente.");
    if (
      s.ingredients.some(
        (x) =>
          x.id !== i.id && x.name.toLowerCase() === i.name.trim().toLowerCase(),
      )
    )
      throw Error("Ingrediente já cadastrado.");
    const changed =
      initial &&
      (initial.packagePrice !== i.packagePrice ||
        initial.packageQuantity !== i.packageQuantity);
    const next = changed
      ? {
          ...i,
          history: [
            ...(i.history ?? []),
            {
              day: todayISO(),
              price: initial.packagePrice,
              size: initial.packageQuantity,
            },
          ],
        }
      : i;
    commit({
      ...s,
      ingredients: initial
        ? s.ingredients.map((a) => (i.id === a.id ? next : a))
        : [...s.ingredients, next],
    });
  }
  return (
    <Modal
      title={initial ? "Editar insumo" : "Novo insumo"}
      note="Use o peso líquido da embalagem inteira. O consumo da receita fica na ficha."
      close={close}
      submit={submit}
    >
      <Field
        label="Ingrediente"
        required
        value={i.name}
        set={(name) => patch({ name })}
      />
      <div className="grid2">
        <label>
          Unidade da ficha
          <select
            disabled={inUse}
            value={i.unit}
            onChange={(e) => {
              change(1);
              patch({ unit: e.target.value as Ingredient["unit"] });
            }}
          >
            {["g", "ml", "un"].map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </label>
        {i.unit !== "un" && (
          <label>
            Preencher em
            <select value={scale} onChange={(e) => change(+e.target.value)}>
              <option value={1}>{i.unit}</option>
              <option value={1000}>{i.unit === "g" ? "kg" : "L"}</option>
            </select>
          </label>
        )}
      </div>
      <div className="grid2">
        <Amount
          label="Preço do pacote (R$)"
          value={i.packagePrice}
          set={(packagePrice) => patch({ packagePrice })}
        />
        <Amount
          label={"Conteúdo total (" + unit + ")"}
          step="any"
          value={i.packageQuantity / scale}
          set={(v) => patch({ packageQuantity: v * scale })}
        />
      </div>
      <Amount
        label={"Estoque disponível (" + unit + ")"}
        step="any"
        optional
        hint="Desconhecido"
        value={i.stock === null ? null : i.stock / scale}
        set={(v) => patch({ stock: optionalAmount(v * scale) })}
      />
      {i.packagePrice > 0 && i.packageQuantity > 0 ? (
        <Summary
          name={i.unit === "un" ? "Por unidade" : "Por 100 " + i.unit}
          n={(i.packagePrice / i.packageQuantity) * (i.unit === "un" ? 1 : 100)}
        />
      ) : (
        <p className="warning">
          O custo ficará pendente até preencher preço e conteúdo.
        </p>
      )}
      {i.history?.length ? (
        <details>
          <summary>Preços anteriores</summary>
          {i.history
            .slice()
            .reverse()
            .map((h, j) => (
              <p key={j}>
                {h.day} · {brl(h.price)} / {h.size} {i.unit}
              </p>
            ))}
        </details>
      ) : null}
    </Modal>
  );
}
export function RecipeEditor({
  s,
  close,
  commit,
  initial,
  base = false,
}: { initial?: Product; base?: boolean } & Props) {
  const [p, set] = useState<Product>(
    () =>
      initial ?? {
        id: newId("prod"),
        kind: "cookie",
        unitWeight: 0,
        yield: 1,
        targetMargin: 50,
        feeRate: 0,
        packagingUnitCost: 0,
        labelUnitCost: 0,
        energyBatchCost: 0,
        laborBatchCost: 0,
        otherBatchCost: 0,
        salePrice: null,
        baseDoughGrams: 0,
        recipe: [],
        name: "",
        ...(base ? s.baseDough : {}),
      },
  );
  const [grams, setGrams] = useState(s.baseDough.yieldGrams);
  const patch = (v: Partial<Product>) => set({ ...p, ...v });
  const m = productMetrics(p, s);
  const { recipe, name, energyBatchCost, laborBatchCost, otherBatchCost } = p;
  const dough = {
    name,
    energyBatchCost,
    laborBatchCost,
    otherBatchCost,
    recipe,
    yieldGrams: grams,
  };
  const dm = baseDoughMetrics({ ...s, baseDough: dough });
  const existing = s.products.some((x) => x.id === p.id);
  const edit = (i: RecipeItem, quantity: number) =>
    patch({ recipe: recipe.map((x) => (x === i ? { ...i, quantity } : x)) });
  function submit() {
    if (!name.trim()) throw Error("Preencha o nome.");
    if (base) return commit({ ...s, baseDough: dough });
    if (m.invalidPricing)
      throw Error("Margem + taxa devem somar menos de 100%.");
    if (
      s.products.some(
        (x) =>
          x.id !== p.id && x.name.toLowerCase() === name.trim().toLowerCase(),
      )
    )
      throw Error("Já existe uma ficha com esse nome.");
    if (
      (m.incomplete || p.archived) &&
      s.orders.some(
        (o) => pending(o) && o.items.some((i) => i.productId === p.id),
      )
    )
      throw Error(
        "Esta receita tem pedidos em aberto. Complete a ficha ou resolva os pedidos.",
      );
    commit({
      ...s,
      products: existing
        ? s.products.map((x) => (x.id === p.id ? p : x))
        : [...s.products, p],
    });
  }
  return (
    <Modal
      title={base ? "Massa base" : existing ? "Editar receita" : "Nova receita"}
      note="Defina quantidades para uma receita inteira. Confira o rendimento antes de salvar."
      close={close}
      submit={submit}
    >
      <Field
        label="Nome"
        required
        value={p.name}
        set={(name) => patch({ name })}
      />
      {base ? (
        <Amount
          label="Rendimento (g)"
          step="any"
          min={0.01}
          value={grams}
          set={setGrams}
        />
      ) : (
        <>
          <div className="grid2">
            <label>
              Tipo
              <select
                value={p.kind}
                disabled={existing}
                onChange={(e) =>
                  patch({ kind: e.target.value as Product["kind"] })
                }
              >
                <option value="cookie">Cookie</option>
                <option value="torta">Torta</option>
              </select>
            </label>
            <Amount
              label="Rendimento (un.)"
              step="1"
              min={1}
              value={p.yield}
              set={(v) => patch({ yield: v })}
            />
            <Amount
              label="Peso por unidade (g)"
              step="any"
              value={p.unitWeight}
              set={(unitWeight) => patch({ unitWeight })}
            />
            {p.kind === "torta" && (
              <Amount
                label="Massa por receita (g)"
                value={p.baseDoughGrams}
                set={(baseDoughGrams) => patch({ baseDoughGrams })}
              />
            )}
          </div>
          <div className="grid2">
            <Amount
              label="Margem alvo (%)"
              max={99.99}
              value={p.targetMargin}
              set={(targetMargin) => patch({ targetMargin })}
            />
            <Amount
              label="Taxa (%)"
              max={99.99}
              value={p.feeRate}
              set={(feeRate) => patch({ feeRate })}
            />
            <Amount
              label="Embalagem (R$/un.)"
              value={p.packagingUnitCost}
              set={(packagingUnitCost) => patch({ packagingUnitCost })}
            />
            <Amount
              label="Etiqueta (R$/un.)"
              value={p.labelUnitCost}
              set={(labelUnitCost) => patch({ labelUnitCost })}
            />
          </div>
        </>
      )}
      <h3>Custos por receita</h3>
      <div className="grid2">
        {(
          [
            ["energyBatchCost", "Energia (R$)"],
            ["laborBatchCost", "Mão de obra (R$)"],
            ["otherBatchCost", "Outros (R$)"],
          ] as const
        ).map(([key, label]) => (
          <Amount
            key={key}
            label={label}
            value={p[key]}
            set={(v) => patch({ [key]: v })}
          />
        ))}
      </div>
      <h3>Ingredientes por receita</h3>
      {recipe.map((i) => {
        const a = s.ingredients.find((x) => x.id === i.ingredientId)!;
        return (
          <div key={a.id} className="row ingredient">
            <div className="grow">
              <b>{a.name}</b>
              <small>
                {a.packageQuantity && a.packagePrice
                  ? brl((a.packagePrice * i.quantity) / a.packageQuantity)
                  : "Custo pendente"}
              </small>
            </div>
            <Amount
              label={a.unit}
              step="any"
              value={i.quantity}
              set={(v) => edit(i, v)}
            />
            <button
              type="button"
              aria-label={"Remover " + a.name}
              onClick={() => patch({ recipe: recipe.filter((x) => x !== i) })}
            >
              <Trash2 />
            </button>
          </div>
        );
      })}
      <label>
        Adicionar ingrediente
        <select
          value=""
          onChange={(e) =>
            patch({
              recipe: [
                ...recipe,
                { ingredientId: e.target.value, quantity: 0 },
              ],
            })
          }
        >
          <option value="" disabled>
            Escolha um insumo
          </option>
          {s.ingredients
            .filter((i) => !recipe.some((a) => a.ingredientId === i.id))
            .map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
        </select>
      </label>
      {base ? (
        <Summary name="Custo da massa" n={dm.batchCost} />
      ) : (
        <>
          <Amount
            label="Preço manual por unidade (R$)"
            optional
            min={0.01}
            hint="Deixe vazio para usar a sugestão"
            value={p.salePrice}
            set={(v) => patch({ salePrice: optionalAmount(v) })}
          />
          {m.incomplete ? (
            <p className="warning">
              Ficha pendente. Revise ingredientes, rendimento, margem e taxas
              antes da venda.
            </p>
          ) : (
            <div className="inset">
              {p.kind === "torta" &&
                p.recipe.every(
                  (i) =>
                    s.ingredients.find((a) => a.id === i.ingredientId)?.unit ===
                    "g",
                ) &&
                Math.abs(
                  p.baseDoughGrams +
                    p.recipe.reduce((v, i) => v + i.quantity, 0) -
                    p.unitWeight * p.yield,
                ) > 1 && (
                  <p className="warning">
                    Confira o peso final. A massa e o recheio somam{" "}
                    {num(
                      (p.baseDoughGrams +
                        p.recipe.reduce((v, i) => v + i.quantity, 0)) /
                        p.yield,
                    )}{" "}
                    g por unidade.
                  </p>
                )}
              <Summary name="Custo unitário" n={m.unitCost} />
              <Summary name="Sugestão por unidade" n={m.suggestedPrice} />
              <Summary name="Venda por unidade" n={m.salePrice} />
              <Summary
                name={"Receita inteira · " + p.yield + " un."}
                n={p.yield * m.salePrice}
              />
              <Summary
                name={"Lucro por unidade · " + num(m.margin) + "%"}
                n={m.profit}
              />
              <small>Markup {num(m.markup)}%</small>
            </div>
          )}
          {existing && (
            <label className="row">
              <input
                type="checkbox"
                checked={!!p.archived}
                onChange={(e) => patch({ archived: e.target.checked })}
              />
              Arquivar e retirar das vendas
            </label>
          )}
        </>
      )}
    </Modal>
  );
}
