import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { todayISO, offsetDay, type Order } from "@/lib/fornada";
export function Agenda({
  orders,
  date,
  select,
}: {
  orders: Order[];
  date: string;
  select: (day: string) => void;
}) {
  const [month, setMonth] = useState(() => todayISO().slice(0, 7) + "-01");
  const first = new Date(month + "T12:00:00Z");
  const next = offsetDay(month, 32).slice(0, 7) + "-01";
  const count = Number(offsetDay(next, -1).slice(-2));
  const title = first.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return (
    <details className="calendar">
      <summary>Calendário de entregas</summary>
      <div className="between">
        <button
          aria-label="Mês anterior"
          onClick={() => setMonth(offsetDay(month, -1).slice(0, 7) + "-01")}
        >
          <ChevronLeft />
        </button>
        <b>{title}</b>
        <button aria-label="Próximo mês" onClick={() => setMonth(next)}>
          <ChevronRight />
        </button>
      </div>
      <div className="days">
        {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((n) => (
          <small key={n}>{n}</small>
        ))}
        {Array.from({ length: count }, (_, n) => {
          const day = offsetDay(month, n);
          const number = orders.filter(
            (o) => o.deliveryDate === day && o.status !== "cancelado",
          ).length;
          return (
            <button
              key={day}
              aria-label={day + " · " + number + " entregas"}
              aria-pressed={date === day}
              style={
                n === 0 ? { gridColumnStart: first.getUTCDay() + 1 } : undefined
              }
              onClick={() => select(day === date ? "" : day)}
            >
              {n + 1}
              {number > 0 && <span>{number}</span>}
            </button>
          );
        })}
      </div>
      <small>
        Contagem de todas as encomendas da data, exceto as canceladas. Toque no
        dia para filtrar a agenda.
      </small>
    </details>
  );
}
