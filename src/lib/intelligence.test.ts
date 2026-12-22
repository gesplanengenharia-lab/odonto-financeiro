import { describe, it, expect } from "vitest";
import { financialIntelligence as analyze, type Txn } from "./finance";
import { reconcileLocal, parseLocalCSV } from "./intelligence-reconciliation";
import { deduplicateClinicorp } from "./clinicorp-readonly.server";
const txn = (overrides: Partial<Txn> = {}): Txn => ({
  id: "id",
  kind: "entrada",
  payment_method: "pix",
  status: "pendente",
  competence_date: "2026-10-01",
  due_date: "2026-11-10",
  paid_date: null,
  gross_amount: 100,
  fee_amount: 0,
  net_amount: 100,
  description: "Teste",
  person: null,
  category_id: null,
  nature: null,
  installment_number: 1,
  installment_total: 1,
  group_id: null,
  notes: null,
  ...overrides,
});
const paid = txn({ status: "pago", paid_date: "2026-11-12" });
const check = (list: Txn[], month = "2026-11") =>
  analyze(list, month, "2026-11-20");
const reconcile = (amount: number) =>
  reconcileLocal(
    [["12/11/2026", amount, "id"]],
    { date: 0, amount: 1, reference: 2, method: -1 },
    [paid],
  )[0];
describe("Inteligência financeira", () => {
  it("distingue venda e baixa de outro mês", () => {
    expect(check([paid], "2026-10")).toMatchObject({ sales: 100, received: 0 });
    expect(check([paid])).toMatchObject({
      sales: 0,
      received: 100,
      oldSales: 100,
    });
  });
  it("não soma IDs repetidos", () =>
    expect(check([paid, paid]).received).toBe(100));
  it("não liquida por vencimento", () =>
    expect(check([txn()])).toMatchObject({
      overdue: 100,
      open: 100,
      received: 0,
    }));
  it("revisa parciais", () =>
    expect(reconcile(40)?.status).toContain("parcial"));
  it("revisa estornos", () =>
    expect(reconcile(-100)?.status).toContain("estorno"));
  it("lê CSV brasileiro", () =>
    expect(parseLocalCSV("Data;Valor\n12/11/2026;100,00")[1]).toEqual([
      "12/11/2026",
      "100,00",
    ]));
  it("projeta 24 meses", () =>
    expect(
      check([txn({ due_date: "2026-12-01" })]).projection[0]?.received,
    ).toBe(100));
  it("deduplica versões", () => {
    const record = { externalId: "1", updatedAt: "2026-12-01", payload: {} };
    expect(deduplicateClinicorp([record, record])).toHaveLength(1);
  });
});
import { clinicorpTotals } from "./clinicorp-readonly.server";
it("consulta apenas totais mensais e não repassa campos extras", async () => {
  const env = {
    CLINICORP_USER: "fake",
    CLINICORP_TOKEN: "fixture",
    CLINICORP_SUBSCRIBER_ID: "test",
    CLINICORP_BUSINESS_ID: "1",
  };
  const paths: string[] = [];
  const results = await clinicorpTotals(
    "2026-11",
    env,
    async (url, options) => {
      paths.push(String(url));
      expect(options?.method).toBe("GET");
      return Response.json({
        in: 100,
        out: 70,
        in_forecast: 125,
        totalPaymentsAmount: 90,
        totalDebitAmount: 10,
        extra: "ignore",
      });
    },
  );
  expect(paths).toHaveLength(2);
  expect(paths[0]).toContain("from=2026-11-01&to=2026-11-30");
  expect(results).toEqual({
    month: "2026-11",
    income: 100,
    expenses: 70,
    forecast: 125,
    payments: 90,
    debit: 10,
  });
  await expect(
    clinicorpTotals("2026-11", env, async () => Response.json({})),
  ).rejects.toThrow();
});
import { agingBuckets, simulateMonth } from "./finance";
it("não soma a venda inteira nem aplica atrasos à entrada", () => {
  expect(simulateMonth([300000, 30, 100000, 10, 150000])).toEqual({
    upfront: 90000,
    collectible: 90000,
    income: 180000,
    result: 30000,
  });
  expect(simulateMonth([300000, 101, 0, 0, 0])).toBeNull();
});
it("separa dias de atraso sem sobreposição", () => {
  const rows = [
    "2026-11-20",
    "2026-11-19",
    "2026-11-13",
    "2026-11-12",
    "2026-11-04",
    "2026-10-20",
    "2026-09-20",
  ].map((due_date) => txn({ due_date }));
  expect(
    agingBuckets([...rows, paid], "2026-11-20").map((b) => b.total),
  ).toEqual([200, 100, 100, 100, 100]);
});

it("reconhece uma única unidade e bloqueia a consulta ambígua", async () => {
  const env = { CLINICORP_USER: "api@demo", CLINICORP_TOKEN: "fixture" };
  let calls = 0;
  const result = await clinicorpTotals("2026-11", env, async (url) => {
    calls++;
    const u = new URL(String(url));
    expect(u.searchParams.get("subscriber_id")).toBe("demo");
    if (u.pathname.endsWith("/business/list"))
      return Response.json([{ id: 88 }]);
    expect(u.searchParams.get("business_id")).toBe("88");
    return Response.json({
      in: 150,
      out: 20,
      in_forecast: 135,
      totalPaymentsAmount: 152,
      totalDebitAmount: 15,
    });
  });
  expect(calls).toBe(3);
  expect(result.income).toBe(150);
  let attempts = 0;
  await expect(
    clinicorpTotals("2026-11", env, async () => {
      attempts++;
      return Response.json([{ id: 11 }, { id: 12 }]);
    }),
  ).rejects.toThrow("ID da clínica");
  expect(attempts).toBe(1);
});
it("distingue autenticação de falha de rede sem exibir conteúdo externo", async () => {
  const env = { CLINICORP_USER: "api@demo", CLINICORP_TOKEN: "fixture" };
  await expect(
    clinicorpTotals(
      "2026-11",
      env,
      async () => new Response("private", { status: 401 }),
    ),
  ).rejects.toThrow(/^business\/list · HTTP 401 · Confira o acesso da API\.$/);
  await expect(
    clinicorpTotals("2026-11", env, async () => {
      throw Error("private");
    }),
  ).rejects.toThrow(
    /^business\/list · Falha na comunicação com o Clinicorp\.$/,
  );
});
