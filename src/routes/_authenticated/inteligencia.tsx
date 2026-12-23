import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import type { Database } from "@/integrations/supabase/types";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { readClinicorp } from "@/lib/intelligence.functions";
import {
  formatBRL,
  formatMonth,
  formatDate,
  monthKey,
  todayISO,
  simulateMonth,
} from "@/lib/finance";
import { MonthPicker } from "@/components/finance/ui";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/_authenticated/inteligencia")({
  head: () =>
    pageHead(
      "Visão dos sócios",
      "Indicadores mensais do Clinicorp · Essencial Odontologia",
    ),
  validateSearch: (s: Record<string, unknown>): { month?: string } =>
    typeof s["month"] === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s["month"])
      ? { month: s["month"] }
      : {},
  component: Dashboard,
});

function Metric({
  label,
  value,
  note,
  featured = false,
}: {
  label: string;
  value: string;
  note: string;
  featured?: boolean;
}) {
  return (
    <div
      className={
        featured
          ? "rounded-2xl bg-sidebar p-5 text-sidebar-foreground"
          : "surface-card p-5"
      }
    >
      <p className="text-sm font-medium opacity-80">{label}</p>
      <p className="my-3 text-2xl font-semibold tabular-nums tracking-tight">
        {value}
      </p>
      <p className="text-xs opacity-75">{note}</p>
    </div>
  );
}
const percent = (n: number, d: number) =>
  d > 0
    ? (n / d).toLocaleString("pt-BR", {
        style: "percent",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : "Sem base";

function Dashboard() {
  const { month = monthKey(todayISO()) } = Route.useSearch();
  const navigate = Route.useNavigate();
  const select = (month: string) => void navigate({ search: { month } });
  const load = useServerFn(readClinicorp);
  const q = useQuery({
    queryKey: ["clinicorp-only", month],
    queryFn: () => load({ data: { month } }),
    retry: false,
    gcTime: 0,
    staleTime: 300000,
    refetchInterval: (query) => (query.state.data?.ok ? 900000 : false),
    refetchIntervalInBackground: false,
  });
  const response = q.isError ? undefined : q.data;
  const live =
    response?.ok && response.totals.month === month ? response.totals : null;
  const report =
    response?.report?.period === month + "-01" ? response.report : null;
  const cash = live ?? report;
  const result = cash
    ? (Math.round(cash.income * 100) - Math.round(cash.expenses * 100)) / 100
    : null;
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.17em] text-primary">
            Essencial Odontologia · Clinicorp
          </p>
          <h1 className="mt-2 text-3xl sm:text-4xl">Visão dos sócios</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Fonte exclusiva · Clinicorp
          </p>
        </div>
        <MonthPicker value={month} onChange={select} />
      </header>
      <section className="surface-card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <strong>{formatMonth(month, true)}</strong>
          <Button
            variant="outline"
            disabled={q.isFetching}
            onClick={() => void q.refetch()}
          >
            <RefreshCw className="mr-2 size-4" />
            {q.isFetching ? "Consultando…" : "Atualizar Clinicorp"}
          </Button>
        </div>
        {q.isPending ? (
          <p role="status">Consultando o Clinicorp…</p>
        ) : q.isError ? (
          <p role="alert">Falha na consulta ao servidor. Confira sua sessão.</p>
        ) : live ? (
          <p className="text-sm">
            Fluxo de caixa via API ·{" "}
            {new Date(q.dataUpdatedAt).toLocaleString("pt-BR", {
              timeZone: "America/Sao_Paulo",
            })}{" "}
            · Brasília. Atualização a cada 15 minutos com a tela ativa.
          </p>
        ) : (
          <p
            className="text-sm text-amber-900 dark:text-amber-200"
            role="alert"
          >
            Atualização ao vivo indisponível.{" "}
            {response?.ok === false ? response.issue : ""}
          </p>
        )}
        {response?.historyError && (
          <p role="alert">
            Não foi possível consultar o histórico do Clinicorp.
          </p>
        )}
        {report && (
          <p className="text-sm text-muted-foreground">
            {partial(report) && <strong>Parcial · </strong>}
            {report.source} · {report.unit_name} · Conferido em{" "}
            {formatDate(report.captured_on)}.{" "}
            {live
              ? "Vendas e cobrança são desta consulta histórica."
              : "Todos os valores abaixo são desta consulta histórica."}
          </p>
        )}
        {!!response?.available.length && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">
              Relatórios conferidos
            </span>
            {response.available.map((m) => (
              <Button
                key={m}
                size="sm"
                variant={month === m ? "default" : "outline"}
                onClick={() => select(m)}
              >
                {formatMonth(m, false).slice(0, 3)} / {m.slice(2, 4)}
              </Button>
            ))}
          </div>
        )}
      </section>
      {!q.isPending && !cash && (
        <div className="surface-card p-7">
          <h2 className="text-xl">Dados indisponíveis para este mês</h2>
          <p className="mt-2 text-sm">
            A consulta não trouxe valores confirmados pelo Clinicorp. Selecione
            um período com relatório disponível.
          </p>
        </div>
      )}
      {response?.year?.length ? (
        <Annual
          key={month.slice(0, 4)}
          rows={response.year}
          select={select}
          month={month}
        />
      ) : null}
      {cash && result !== null && (
        <>
          <section
            aria-label="Fluxo de caixa"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Metric
              label="Resultado de caixa"
              value={formatBRL(result)}
              note="Entradas menos saídas do mês"
              featured
            />
            <Metric
              label="Entradas"
              value={formatBRL(cash.income)}
              note="Fluxo de caixa do Clinicorp"
            />
            <Metric
              label="Saídas"
              value={formatBRL(cash.expenses)}
              note="Fluxo de caixa do Clinicorp"
            />
            <Metric
              label="Margem de caixa"
              value={percent(result, cash.income)}
              note="Resultado dividido pelas entradas"
            />
          </section>
          {report && (
            <>
              <section className="space-y-3">
                <h2 className="text-xl">Vendas e conversão</h2>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <Metric
                    label="Vendas do mês"
                    value={formatBRL(report.sales)}
                    note="Meta de Vendas · Total realizado"
                  />
                  <Metric
                    label="Oportunidades"
                    value={formatBRL(report.opportunities)}
                    note="Valor das oportunidades"
                  />
                  <Metric
                    label="Vendas na conversão"
                    value={formatBRL(report.converted)}
                    note="Relatório de oportunidades"
                  />
                  <Metric
                    label="Conversão em valor"
                    value={percent(report.converted, report.opportunities)}
                    note="Vendas na conversão ÷ oportunidades"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Os dois indicadores de vendas vêm de relatórios distintos. A
                  conversão considera apenas o relatório de oportunidades.
                </p>
              </section>
              <section className="space-y-3">
                <h2 className="text-xl">Cobrança e inadimplência</h2>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Metric
                    label="Previsão"
                    value={formatBRL(report.forecast)}
                    note="Relatório de inadimplência"
                  />
                  <Metric
                    label="Entrada no relatório"
                    value={formatBRL(report.collected)}
                    note="Já considerada nesta análise de cobrança"
                  />
                  <Metric
                    label="Inadimplência"
                    value={formatBRL(report.overdue)}
                    note={
                      percent(report.overdue, report.forecast) + " da previsão"
                    }
                  />
                </div>
                {unclassified(report) > 0 && (
                  <p className="rounded-xl bg-muted p-3 text-sm">
                    Dos valores previstos,{" "}
                    <strong>{formatBRL(unclassified(report))}</strong> ainda não
                    constam como entrada ou inadimplência no relatório.
                  </p>
                )}
              </section>
            </>
          )}
          {live && (
            <section className="space-y-3">
              <h2 className="text-xl">Previsão e pagamentos via API</h2>
              <div className="grid gap-4 sm:grid-cols-3">
                <Metric
                  label="Entradas previstas"
                  value={formatBRL(live.forecast)}
                  note="Fluxo de caixa"
                />
                <Metric
                  label="Pagamentos"
                  value={formatBRL(live.payments)}
                  note="Relatório de pagamentos"
                />
                <Metric
                  label="Débitos"
                  value={formatBRL(live.debit)}
                  note="Relatório de pagamentos"
                />
              </div>
            </section>
          )}
          <details className="surface-card p-4">
            <summary className="cursor-pointer">
              Simular caixa · cenário separado dos indicadores
            </summary>
            <Forecast key={month} month={month} actual={result} />
          </details>
        </>
      )}
    </div>
  );
}
function Forecast({ actual, month }: { actual: number; month: string }) {
  const labels = [
    "Meta de vendas (R$)",
    "Entrada média (%)",
    "Parcelas de vendas anteriores a vencer no mês (R$)",
    "Atrasos esperados nas parcelas (%)",
    "Saídas previstas (R$)",
  ];
  const [fields, setFields] = useState(["", "", "", "", ""]);
  const calc = fields.every((x) => x.trim() !== "")
    ? simulateMonth(fields.map(Number))
    : null;
  return (
    <section className="surface-card space-y-4 p-6">
      <div>
        <h2 className="text-xl">Quanto deve entrar no caixa?</h2>
        <p className="text-sm text-muted-foreground">
          Simulação de {formatMonth(month, true)}. Use entradas líquidas de
          taxas. Inclua nas saídas os investimentos que serão pagos no mês. Os
          campos são temporários.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {labels.map((label, i) => (
          <label
            className="flex flex-col justify-between gap-2 text-sm"
            key={label}
          >
            {label}
            <input
              type="number"
              min="0"
              max={i === 1 || i === 3 ? 100 : undefined}
              step="0.01"
              inputMode="decimal"
              className="min-w-0 rounded-lg border bg-background p-3"
              value={fields[i]}
              onChange={(e) =>
                setFields(fields.map((v, k) => (k === i ? e.target.value : v)))
              }
            />
          </label>
        ))}
      </div>
      {calc ? (
        <div
          aria-live="polite"
          className="grid gap-3 rounded-xl bg-muted p-4 text-sm sm:grid-cols-2"
        >
          <p>Entradas de novas vendas · {formatBRL(calc.upfront)}</p>
          <p>Parcelas após atrasos · {formatBRL(calc.collectible)}</p>
          <strong>Recebimento previsto · {formatBRL(calc.income)}</strong>
          <strong>
            Resultado de caixa previsto · {formatBRL(calc.result)}
          </strong>
          <p>Resultado de caixa no Clinicorp · {formatBRL(actual)}</p>
          <p>Realizado menos previsto · {formatBRL(actual - calc.result)}</p>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Preencha os cinco campos com valores positivos ou zero. Percentuais
          vão de 0 a 100.
        </p>
      )}
    </section>
  );
}

type Report = Database["public"]["Tables"]["clinicorp_monthly_reports"]["Row"];
const cents = (v: number) => Math.round(100 * v);
const unclassified = (r: Report) =>
  (cents(r.forecast) - cents(r.collected) - cents(r.overdue)) / 100;
const partial = (r: Report) =>
  r.captured_on.slice(0, 7) === r.period.slice(0, 7);
function Annual({
  rows,
  month,
  select,
}: {
  rows: Report[];
  month: string;
  select: (m: string) => void;
}) {
  const [phase, setPhase] = useState(0);
  const year = month.slice(0, 4);
  const subset = rows.filter(
    (r) =>
      !phase ||
      (phase === 1 ? r.period < "2026-08-01" : r.period >= "2026-08-01"),
  );
  const sum = (key: "income" | "expenses" | "sales" | "overdue") =>
    subset.reduce((n, r) => n + cents(r[key]), 0);
  const result = sum("income") - sum("expenses");
  const peak = Math.max(
    1,
    ...subset.map((r) => Math.abs(cents(r.income) - cents(r.expenses))),
  );
  return (
    <section className="surface-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl">Acumulado de {year}</h2>
        {year === "2026" && (
          <div className="flex flex-wrap gap-2">
            {["Ano", "Antiga · jan–jul", "Nova · ago–dez"].map((name, i) => (
              <Button
                key={name}
                aria-pressed={phase === i}
                size="sm"
                variant={phase === i ? "default" : "outline"}
                onClick={() => setPhase(i)}
              >
                {name}
              </Button>
            ))}
          </div>
        )}
      </div>
      {!subset.length ? (
        <p>Sem relatórios conferidos neste período.</p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            Histórico Clinicorp · {subset[0]?.unit_name} · {subset.length} de{" "}
            {[12, 7, 5][phase]} meses disponíveis
            {subset
              .filter(partial)
              .map((r) => " · Parcial até " + formatDate(r.captured_on))
              .join("")}
          </p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric
              label="Resultado acumulado"
              value={formatBRL(result / 100)}
              note={
                result < 0
                  ? "As saídas superaram as entradas"
                  : "Entradas menos saídas"
              }
              featured
            />
            <Metric
              label="Entradas acumuladas"
              value={formatBRL(sum("income") / 100)}
              note="Fluxo de caixa"
            />
            <Metric
              label="Saídas acumuladas"
              value={formatBRL(sum("expenses") / 100)}
              note="Fluxo de caixa"
            />
            <Metric
              label="Vendas acumuladas"
              value={formatBRL(sum("sales") / 100)}
              note="Total realizado no período"
            />
          </div>
          <details>
            <summary className="cursor-pointer text-sm font-medium">
              Comparar meses · caixa, vendas e inadimplência
            </summary>
            <div className="overflow-x-auto">
              <table className="mt-3 w-full whitespace-nowrap text-right text-sm tabular-nums">
                <thead>
                  <tr>
                    {[
                      "Mês",
                      "Vendas",
                      "Entradas",
                      "Saídas",
                      "Inadimplência",
                      "Resultado",
                    ].map((x) => (
                      <th key={x} className="p-2 font-medium">
                        {x}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {subset.map((r) => {
                    const m = r.period.slice(0, 7),
                      net = cents(r.income) - cents(r.expenses);
                    return (
                      <tr
                        key={m}
                        className={month === m ? "bg-muted" : "border-t"}
                      >
                        <th className="p-2">
                          <button
                            className="cursor-pointer underline underline-offset-4"
                            onClick={() => select(m)}
                          >
                            {formatMonth(m, false)}
                            {partial(r) ? " · parcial" : ""}
                          </button>
                        </th>
                        {[r.sales, r.income, r.expenses, r.overdue].map(
                          (v, i) => (
                            <td key={i} className="p-2">
                              {formatBRL(v)}
                            </td>
                          ),
                        )}
                        <td className="p-2 font-semibold">
                          {formatBRL(net / 100)}
                          <div className="mt-1 h-1 rounded-full bg-muted-foreground/10">
                            <div
                              className={
                                net < 0
                                  ? "h-full rounded-full bg-rose-500"
                                  : "h-full rounded-full bg-emerald-500"
                              }
                              style={{
                                width: (Math.abs(net) * 100) / peak + "%",
                              }}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
