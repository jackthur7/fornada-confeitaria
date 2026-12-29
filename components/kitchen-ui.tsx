import { useState, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import {
  formatBRL as brl,
  formatNumber as num,
  type Ingredient,
} from "@/lib/fornada";
export function Modal({
  title,
  note,
  children,
  close,
  submit,
  action = "Salvar",
}: {
  title: string;
  note: string;
  children: ReactNode;
  close: () => void;
  submit?: () => void;
  action?: string;
}) {
  const [error, setError] = useState("");
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent
        className="jk-modal"
        onInteractOutside={(e) => e.preventDefault()}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            try {
              submit?.();
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          <header>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{note}</DialogDescription>
          </header>
          <div className="jk-fields">{children}</div>
          <footer>
            {error && (
              <p className="bad" role="alert">
                {error}
              </p>
            )}
            <button type="button" onClick={close}>
              {submit ? "Cancelar" : "Fechar"}
            </button>
            {submit && (
              <button type="submit" className="primary">
                {action}
              </button>
            )}
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  );
}
export function Field({
  label,
  value,
  set,
  type = "text",
  required = false,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  type?: string;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        value={value}
        maxLength={180}
        type={type}
        required={required}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export function Amount({
  label,
  value,
  set,
  step = "0.01",
  min = 0,
  max = 9999999,
  optional = false,
  hint,
}: {
  label: string;
  value: number | null;
  set: (v: number) => void;
  step?: string;
  min?: number;
  max?: number;
  optional?: boolean;
  hint?: string;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        inputMode={step === "1" ? "numeric" : "decimal"}
        required={!optional}
        placeholder={hint}
        step={step}
        min={min}
        max={max}
        value={value === null || !Number.isFinite(value) ? "" : value}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
    </label>
  );
}
export const optionalAmount = (n: number) => (Number.isFinite(n) ? n : null);
export function Metric({
  name,
  value,
  note,
  negative = false,
}: {
  name: string;
  value: ReactNode;
  note: ReactNode;
  negative?: boolean;
}) {
  return (
    <article className="stat">
      <span>{name}</span>
      <strong className={negative ? "bad" : ""}>{value}</strong>
      <small>{note}</small>
    </article>
  );
}
export function Qty({ i, n }: { i: Ingredient; n: number }) {
  return (
    <>
      {num(n >= 1000 && i.unit !== "un" ? n / 1000 : n, 4)}{" "}
      {n >= 1000 && i.unit !== "un" ? (i.unit === "g" ? "kg" : "L") : i.unit}
    </>
  );
}
export function Summary({ name, n }: { name: string; n: number }) {
  return (
    <div className="between">
      <span>{name}</span>
      <b className={n < 0 ? "bad" : ""}>{brl(n)}</b>
    </div>
  );
}
export function download(file: string, data: unknown) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  a.download = file + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
