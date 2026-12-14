import { afterEach, expect, it, vi } from "vitest";
import {
  monthlyRevenueControlQuery,
  saveMonthlyRevenueControl,
  type MonthlyRevenueControl,
} from "./revenue-control-queries";

const state = vi.hoisted(() => ({
  filters: [] as unknown[][],
  writes: 0,
  inserted: null as unknown,
  updated: null as unknown,
  data: [{ id: "control" }] as unknown[],
  error: null as null | { code: string },
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => {
      const builder = {
        select: (columns?: string) =>
          columns === "id" ? Promise.resolve({ data: state.data, error: state.error }) : builder,
        insert: (payload: unknown) => {
          state.writes++;
          state.inserted = payload;
          return builder;
        },
        update: (payload: unknown) => {
          state.writes++;
          state.updated = payload;
          return builder;
        },
        eq: (...args: unknown[]) => {
          state.filters.push(args);
          return builder;
        },
        abortSignal: () => builder,
        maybeSingle: async () => ({ data: null, error: null }),
      };
      return builder;
    },
  },
}));

const before: MonthlyRevenueControl = {
  id: "control",
  month: "2026-11-01",
  informed_revenue: 100,
  notes: null,
  version: 4,
  created_at: "",
  updated_at: "",
  updated_by: null,
};

afterEach(() => {
  state.filters = [];
  state.writes = 0;
  state.inserted = null;
  state.updated = null;
  state.data = [{ id: "control" }];
  state.error = null;
});

it("consulta somente o controle da competência solicitada", async () => {
  const options = monthlyRevenueControlQuery("2026-11");
  expect(options.queryKey).toEqual(["monthly-revenue-control", "2026-11"]);
  const queryFn = options.queryFn as (context: { signal: AbortSignal }) => Promise<unknown>;
  await queryFn({ signal: new AbortController().signal });
  expect(state.filters).toEqual([["month", "2026-11-01"]]);
});

it("atualiza apenas o ID, mês e versão abertos para edição", async () => {
  await saveMonthlyRevenueControl("2026-11", 0, "Zero informado explicitamente", before);
  expect(state.filters).toEqual([
    ["id", "control"],
    ["month", "2026-11-01"],
    ["version", 4],
  ]);
  expect(state.updated).toEqual({ informed_revenue: 0, notes: "Zero informado explicitamente" });
});

it("não permite reutilizar um controle aberto em outro mês", async () => {
  await expect(saveMonthlyRevenueControl("2026-12", 100, "", before)).rejects.toThrow(
    "outro mês",
  );
  expect(state.writes).toBe(0);
});

it("cria somente o controle do mês escolhido", async () => {
  await saveMonthlyRevenueControl("2026-12", 235014.31, "  Controle externo  ", null);
  expect(state.inserted).toEqual({
    month: "2026-12-01",
    informed_revenue: 235014.31,
    notes: "Controle externo",
  });
});

it("rejeita valor ausente, negativo ou inválido antes de gravar", async () => {
  await expect(saveMonthlyRevenueControl("2026-11", Number.NaN, "", null)).rejects.toThrow();
  await expect(saveMonthlyRevenueControl("2026-11", -1, "", null)).rejects.toThrow();
  expect(state.writes).toBe(0);
});
