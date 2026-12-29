import { z } from "zod";
import { validDay, orderTotal, type FornadaState } from "./fornada";
const n = z.number().finite().min(0).max(1e12);
const id = z
  .string()
  .regex(/^[a-zA-Z0-9_-]{1,128}$/)
  .refine((v) => !(v in Object.prototype));
const day = z.string().refine(validDay);
const name = z.string().trim().min(1).max(180);
const recipe = z.array(z.object({ ingredientId: id, quantity: n }));
const costs = {
  recipe,
  energyBatchCost: n,
  laborBatchCost: n,
  otherBatchCost: n,
  name,
};
const amounts = z.record(id, n);
const schema = z
  .object({
    ingredients: z.array(
      z.object({
        id,
        name,
        unit: z.enum(["un", "g", "ml"]),
        packagePrice: n,
        packageQuantity: n,
        stock: n.nullable(),
        history: z.array(z.object({ day, price: n, size: n })).optional(),
      }),
    ),
    baseDough: z.object({ ...costs, yieldGrams: n }),
    products: z.array(
      z.object({
        ...costs,
        id,
        kind: z.enum(["torta", "cookie"]),
        size: z.enum(["P", "M", "G"]).optional(),
        unitWeight: n,
        yield: n.int().positive(),
        targetMargin: n.max(100),
        feeRate: n.max(100),
        packagingUnitCost: n,
        labelUnitCost: n,
        salePrice: n.nullable(),
        baseDoughGrams: n,
        archived: z.boolean().optional(),
      }),
    ),
    orders: z.array(
      z.object({
        id,
        customer: name,
        deliveryDate: day,
        notes: z.string().max(4000),
        status: z.enum([
          "pendente",
          "em_producao",
          "pronto",
          "entregue",
          "cancelado",
        ]),
        time: z
          .string()
          .regex(/^($|([01]\d|2[0-3]):[0-5]\d)$/)
          .optional(),
        paid: n.optional(),
        method: z.string().max(50).optional(),
        produced: z.boolean().optional(),
        items: z
          .array(
            z.object({
              id,
              productId: id,
              quantity: n.int().positive().max(100000),
              unitPrice: n.positive(),
              name: name.optional(),
              fee: n.max(100).optional(),
              cost: n.optional(),
            }),
          )
          .min(1),
      }),
    ),
    expenses: z
      .array(z.object({ id, day, name, amount: n.positive() }))
      .optional(),
    runs: z
      .array(
        z.object({
          day,
          orderIds: z.array(id),
          used: amounts,
          extra: amounts,
          dough: n,
        }),
      )
      .optional(),
  })
  .strict();
const unique = (arr: string[]) => new Set(arr).size === arr.length;
export function validate(raw: unknown): FornadaState | null {
  const result = schema.safeParse(raw);
  if (!result.success) return null;
  const s = result.data;
  const ingredients = new Set(s.ingredients.map((i) => i.id)),
    products = new Set(s.products.map((i) => i.id));
  if (
    ingredients.size !== s.ingredients.length ||
    products.size !== s.products.length ||
    !unique(s.orders.map((o) => o.id))
  )
    return null;
  if (
    s.products.some(
      (p) =>
        Math.round(100 * p.targetMargin) + Math.round(100 * p.feeRate) >= 10000,
    )
  )
    return null;
  if (
    [s.baseDough, ...s.products].some(
      (p) =>
        !unique(p.recipe.map((i) => i.ingredientId)) ||
        p.recipe.some((i) => !ingredients.has(i.ingredientId)),
    )
  )
    return null;
  if (
    s.orders.some(
      (o) =>
        !unique(o.items.map((i) => i.id)) ||
        o.items.some((i) => !products.has(i.productId)) ||
        (o.paid ?? 0) > orderTotal(o),
    )
  )
    return null;
  return s;
}
