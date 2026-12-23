import { render, screen, cleanup } from "@testing-library/react";
import type { ComponentType } from "react";
import { vi, it, expect, afterEach } from "vitest";
const state = vi.hoisted(() => ({
  report: null as Record<string, unknown> | null,
  live: false,
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({
    options,
    useSearch: () => ({ month: "2026-11" }),
    useNavigate: () => vi.fn(),
  }),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@/lib/intelligence.functions", () => ({ readClinicorp: vi.fn() }));
vi.mock("@/components/finance/ui", () => ({ MonthPicker: () => null }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({
    isPending: false,
    isError: false,
    dataUpdatedAt: 1,
    data: {
      ok: state.live,
      report: state.report,
      year:
        state.report?.["captured_on"] === "2026-11-15"
          ? [sign("2026-07-01"), state.report]
          : [],
      available: [],
      issue: "HTTP 401",
      totals: {
        month: "2026-11",
        income: 333,
        expenses: 100,
        forecast: 123,
        payments: 23,
        debit: 2,
      },
    },
  }),
}));
import { Route } from "@/routes/_authenticated/inteligencia";
const Panel = Route.options.component as ComponentType;
const sign = (period: string) => ({
  period,
  source: "Clinicorp",
  captured_on: "2026-12-22",
  income: 100,
  expenses: 40,
  sales: 800,
  converted: 200,
  opportunities: 500,
  forecast: 300,
  collected: 290,
  overdue: 10,
});
afterEach(() => {
  cleanup();
  state.report = null;
  state.live = false;
});
it("não exibe zero nem dados de outro período quando a API falha", () => {
  state.report = sign("2026-10-01");
  render(<Panel />);
  expect(screen.getByText(/Dados indisponíveis/)).toBeTruthy();
  expect(screen.queryByText(/R\$/)).toBeNull();
});
it("mantém o relatório histórico identificado quando a API falha", () => {
  state.report = sign("2026-11-01");
  render(<Panel />);
  expect(screen.getByText(/HTTP 401/)).toBeTruthy();
  expect(screen.getByText(/60,00$/)).toBeTruthy();
  expect(screen.getByText("40,00%")).toBeTruthy();
});
it("o caixa da API substitui o histórico sem somar os valores", () => {
  state.report = sign("2026-11-01");
  state.live = true;
  render(<Panel />);
  expect(screen.getByText(/233,00/)).toBeTruthy();
  expect(screen.queryByText(/293,00/)).toBeNull();
});
it("separa períodos e preserva valores sem classificação", async () => {
  const { fireEvent } = await import("@testing-library/react");
  state.report = {
    ...sign("2026-11-01"),
    captured_on: "2026-11-15",
    collected: 287.99,
    income: 25.1,
  };
  render(<Panel />);
  expect(screen.getByText(/2,01/)).toBeTruthy();
  expect(screen.getByText(/45,10/)).toBeTruthy();
  fireEvent.click(screen.getByText(/Nova ·/));
  expect(screen.getByText(/1 de 5 meses/)).toBeTruthy();
  expect(screen.getByText(/As saídas superaram/)).toBeTruthy();
  fireEvent.click(screen.getByText(/Antiga ·/));
  expect(screen.getByText(/1 de 7 meses/)).toBeTruthy();
  expect(screen.queryByText(/As saídas superaram/)).toBeNull();
});
