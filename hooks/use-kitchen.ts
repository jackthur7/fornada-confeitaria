import { useState, useEffect, useCallback, useRef } from "react";
import { demonstration } from "@/lib/demo";
import { validate } from "@/lib/validation";
import { type FornadaState as State, newId } from "@/lib/fornada";
type RecordData = { state: State; version: number };
type Status = "loading" | "saving" | "saved" | "conflict" | "failed" | "draft";
type Result = { status: Status; message?: string; state: State | null };
type Session = {
  key: string;
  version: number;
  pending?: State;
  busy?: boolean;
  remote?: RecordData;
};
export function useKitchen(uid: string, demo = false) {
  const base = "fornada:v4:" + uid + ":";
  const [result, show] = useState<Result>({ state: null, status: "loading" });
  const ref = useRef<Session>({ key: "", version: 0 });
  const save = useCallback(async function persist() {
    const x = ref.current;
    if (!x.pending || x.busy || x.remote) return;
    x.busy = true;
    const state = x.pending;
    show({ state, status: "saving" });
    try {
      const res = await fetch("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: x.version, state }),
      });
      const r = (await res.json()) as { version: number; error?: string };
      if (!res.ok || !Number.isSafeInteger(r.version)) {
        if (res.status === 409) {
          const latest = await fetch("/api/state", { cache: "no-store" });
          if (!latest.ok)
            throw Error("Não foi possível comparar versões. Tente novamente.");
          x.remote = (await latest.json()) as RecordData;
          if (JSON.stringify(x.remote?.state) === JSON.stringify(x.pending)) {
            x.version = x.remote!.version;
            x.remote = undefined;
            const current = x.pending;
            x.pending = undefined;
            try {
              localStorage.removeItem(x.key);
            } catch {}
            show({ state: current, status: "saved" });
            return;
          }
          show({ state: x.pending, status: "conflict" });
          return;
        }

        throw Error(r.error || "Não foi possível gravar.");
      }
      x.version = r.version;
      if (x.pending === state) {
        x.pending = undefined;
        try {
          localStorage.removeItem(x.key);
        } catch {}
        show({ state, status: "saved" });
      } else {
        try {
          localStorage.setItem(
            x.key,
            JSON.stringify({ version: x.version, state: x.pending }),
          );
        } catch {}
      }
    } catch (e) {
      show({
        state: x.pending ?? state,
        status: "failed",
        message: e instanceof Error ? e.message : "Conexão indisponível.",
      });
      return;
    } finally {
      x.busy = false;
    }
    if (x.pending) void persist();
  }, []);
  const load = useCallback(async () => {
    if (ref.current.pending || ref.current.busy) return;
    if (demo) {
      show({ state: demonstration(), status: "saved" });
      return;
    }
    const x: Session = { key: base + newId("local"), version: 0 };
    ref.current = x;
    show({ state: null, status: "loading" });
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      const data = (await res.json()) as RecordData & { error?: string };
      if (!res.ok || !data.state || !data.version)
        throw Error(data.error || "Falha ao abrir a cozinha.");
      if (x !== ref.current) return;
      x.version = data.version;
      try {
        const key = Object.keys(localStorage).find((k) => k.startsWith(base));
        if (key) {
          const draft = JSON.parse(localStorage.getItem(key) ?? "null");
          if (draft && validate(draft.state)) {
            x.key = key;
            x.pending = draft.state;
            x.remote = data;
            x.version = draft.version;
            show({
              state: draft.state,
              status: data.version === draft.version ? "draft" : "conflict",
            });
            return;
          }
        }
      } catch {}
      show({ state: data.state, status: "saved" });
    } catch (e) {
      if (x === ref.current)
        show({
          state: null,
          status: "failed",
          message: e instanceof Error ? e.message : "Falha ao carregar.",
        });
    }
  }, [base, demo]);
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    function warn(e: BeforeUnloadEvent) {
      if (ref.current.pending) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", warn);
    window.addEventListener("online", save);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("online", save);
    };
  }, [load, save]);
  const commit = useCallback(
    (next: State) => {
      const x = ref.current;
      if (x.remote) throw Error("Resolva o rascunho antes de continuar.");
      const data = validate(next);
      if (!data)
        throw Error(
          "Dados inválidos. Confira quantidades, datas, preços e margem + taxa abaixo de 100%.",
        );
      if (demo) {
        show({ state: data, status: "saved" });
        return;
      }
      const str = JSON.stringify({ state: data, version: x.version });
      if (new TextEncoder().encode(str).length > 900000)
        throw Error(
          "Limite atingido. Exporte os dados antes de arquivar o histórico.",
        );
      try {
        localStorage.setItem(x.key, str);
      } catch {
        throw Error(
          "Sem espaço para proteger a alteração neste navegador. Libere espaço e tente novamente.",
        );
      }
      x.pending = data;
      show({ state: data, status: "saving" });
      void save();
    },
    [save, demo],
  );
  function resolve(useLocal: boolean) {
    const x = ref.current;
    if (!x.remote) return;
    if (useLocal && x.version === x.remote.version) {
      x.remote = undefined;
      void save();
      return;
    }
    if (useLocal) return;
    const remote = x.remote;
    try {
      localStorage.removeItem(x.key);
    } catch {}
    ref.current = { key: base + newId("local"), version: remote.version };
    show({ status: "saved", state: remote.state });
  }
  return {
    ...result,
    commit,
    load,
    save,
    resolve,
    remote: () => ref.current.remote?.state,
  };
}
