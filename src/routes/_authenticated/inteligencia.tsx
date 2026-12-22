import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import {
  ArrowUpRight,
  BrainCircuit,
  ChevronRight,
  CircleAlert,
  Database,
  Layers,
  RefreshCw,
} from "lucide-react";
import { pageHead } from "@/lib/head";
import { getIntelligence, readClinicorp } from "@/lib/intelligence.functions";
import {
  agingBuckets,
  simulateMonth,
  formatBRL,
  formatDate,
  formatMonth,
  monthKey,
  PAYMENT_LABELS,
  todayISO,
  type Txn,
} from "@/lib/finance";
import { MonthPicker, Pct } from "@/components/finance/ui";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { IntelligenceReconciliation } from "@/components/finance/IntelligenceReconciliation";

export const Route = createFileRoute("/_authenticated/inteligencia")({
  head: () =>
    pageHead(
      "Inteligência financeira",
      "Conferência auditável de competência, baixas, recebíveis e projeções da Essencial Odontologia.",
    ),
  validateSearch: (
    s: Record<string, unknown>,
  ): { month?: string; view?: string } => ({
    ...(typeof s["month"] === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(s["month"])
      ? { month: s["month"] }
      : {}),
    ...(typeof s["view"] === "string" ? { view: s["view"] } : {}),
  }),
  component: Intelligence,
});
const VIEWS = [
  ["resumo", "Visão executiva"],
  ["diagnostico", "Diagnóstico"],
  ["evolucao", "Evolução e 24 meses"],
  ["conciliacao", "Conciliação local"],
  ["simular", "Simular caixa"],
  ["fontes", "Fontes e integrações"],
] as const;
type Detail = { title: string; formula: string; rows: Txn[]; value?: number };
function Intelligence() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const month = search.month ?? monthKey(todayISO());
  const view = VIEWS.some((v) => v[0] === search.view)
    ? (search.view ?? "resumo")
    : "resumo";
  const load = useServerFn(getIntelligence);
  const query = useQuery({
    queryKey: ["txns", "intelligence", month],
    queryFn: () => load({ data: { month } }),
    staleTime: 60000,
    refetchInterval: 900000,
  });
  const a = query.data;
  const [detail, setDetail] = useState<Detail | null>(null);
  const open = (title: string, formula: string, rows: Txn[], value?: number) =>
    setDetail({
      title,
      formula,
      rows,
      ...(value !== undefined ? { value } : {}),
    });
  const card = (
    title: string,
    value: number,
    formula: string,
    rows: Txn[],
    hint: string,
    highlight = false,
  ) => (
    <button
      key={title}
      onClick={() => open(title, formula, rows, value)}
      className={`surface-card group min-w-0 p-5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-primary ${highlight ? "border-primary/40 bg-primary/5" : "hover:border-primary/40"}`}
    >
      <span className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        {title}
        <ArrowUpRight className="h-4 w-4 shrink-0 text-primary" />
      </span>
      <strong className="mt-3 block break-words text-2xl font-semibold tabular-nums sm:text-[1.7rem]">
        {formatBRL(value)}
      </strong>
      <span className="mt-2 block text-xs leading-relaxed text-muted-foreground">
        {hint}
      </span>
    </button>
  );
  const reconRows = a
    ? [
        ...new Map(
          [...a.details.received, ...a.details.expenses, ...a.details.open].map(
            (t) => [t.id, t],
          ),
        ).values(),
      ]
    : [];
  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-primary">
            <BrainCircuit className="h-4 w-4" />
            Essencial Odontologia · inteligência
          </p>
          <h1 className="mt-2 text-3xl sm:text-4xl">Inteligência financeira</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Competência, baixas e próximos recebimentos — cada número com sua
            origem.
          </p>
        </div>
        <MonthPicker
          value={month}
          onChange={(value) => {
            setDetail(null);
            void navigate({ search: (prev) => ({ ...prev, month: value }) });
          }}
        />
      </header>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card px-4 py-3 text-xs text-muted-foreground">
        <Database className="h-4 w-4 text-primary" />
        <span>
          Somente leitura · {formatMonth(month, true)} · lançamentos da
          Essencial
        </span>
        <span className="sm:ml-auto">
          Não é saldo bancário nem confirmação de extrato.
        </span>
      </div>
      <nav
        aria-label="Áreas da inteligência financeira"
        className="flex flex-wrap gap-2 border-b pb-3"
      >
        {VIEWS.map(([key, label]) => (
          <Button
            key={key}
            variant={view === key ? "default" : "ghost"}
            size="sm"
            aria-current={view === key ? "page" : undefined}
            onClick={() =>
              void navigate({ search: (prev) => ({ ...prev, view: key }) })
            }
          >
            {label}
          </Button>
        ))}
      </nav>
      {query.isPending ? (
        <div role="status" className="surface-card animate-pulse p-10">
          Carregando a inteligência financeira de {formatMonth(month, true)}…
        </div>
      ) : query.isError || !a ? (
        <div role="alert" className="surface-card p-6">
          <h2 className="text-xl">Não foi possível conferir os dados.</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {query.error instanceof Error
              ? query.error.message
              : "Nenhum total foi exibido para evitar valores incorretos."}
          </p>
          <Button
            className="mt-4 gap-2"
            variant="outline"
            onClick={() => void query.refetch()}
          >
            <RefreshCw className="h-4 w-4" />
            Tentar novamente
          </Button>
        </div>
      ) : (
        <>
          {a.sourceCount === 0 && (
            <p
              role="status"
              className="rounded-xl border border-dashed p-5 text-sm"
            >
              Nenhum lançamento disponível na base consultada. Isso não
              significa ausência de atividade da clínica.
            </p>
          )}
          {view === "simular" && (
            <Forecast key={month} month={month} actual={a.result} />
          )}
          {view === "resumo" && (
            <>
              {a.informedRevenue !== null &&
                Math.round(a.sales * 100) !==
                  Math.round(a.informedRevenue * 100) && (
                  <aside
                    role="status"
                    className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4"
                  >
                    <strong>
                      Faturamento informado · {formatBRL(a.informedRevenue)}
                    </strong>
                    <p className="text-sm">
                      {a.details.sales.length
                        ? "Diferença entre o informado e o detalhado: " +
                          formatBRL(a.informedRevenue - a.sales)
                        : "Faltam os lançamentos de vendas deste mês."}{" "}
                      Confira as vendas antes de fechar o período. As baixas de
                      meses anteriores ficam separadas.
                    </p>
                  </aside>
                )}
              <section className="surface-card p-5">
                <h2 className="text-xl">Conferência com o Clinicorp</h2>
                <ClinicorpPanel key={month} month={month} local={a.received} />
              </section>
              <section
                aria-label="Indicadores auditáveis"
                className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
              >
                {!a.details.sales.length ? (
                  <div className="surface-card p-5">
                    <p>Vendas por competência</p>
                    <strong>Sem detalhamento</strong>
                  </div>
                ) : (
                  card(
                    "Vendas por competência",
                    a.sales,
                    "Soma do valor bruto das linhas de entrada cuja competência pertence ao mês selecionado. Cada parcela entra uma vez; a venda integral não é somada novamente.",
                    a.details.sales,
                    "Vendas atribuídas ao mês, incluindo suas parcelas futuras.",
                  )
                )}
                {card(
                  "Recebimentos pela baixa",
                  a.received,
                  "Soma do valor líquido de entradas com status pago e data de baixa no mês, até hoje. Inclui vendas antigas. Não usa vencimento como data de recebimento.",
                  a.details.received,
                  `${formatBRL(a.oldSales)} de vendas anteriores.`,
                )}
                {card(
                  "Despesas pagas",
                  a.expenses,
                  "Soma do valor bruto de saídas com status pago e data de baixa no mês, até hoje. Não inclui despesas pendentes.",
                  a.details.expenses,
                  "Somente pagamentos com data de baixa.",
                )}
                {card(
                  "Resultado de caixa",
                  a.result,
                  "Recebimentos pela baixa − despesas pagas. Margem de caixa = resultado ÷ recebimentos × 100; sem recebimentos positivos não há base. Não representa saldo bancário.",
                  a.details.result,
                  a.margin === null
                    ? "Margem: sem base para cálculo."
                    : `Margem de caixa: ${a.margin.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%.`,
                  true,
                )}
              </section>
              <p className="text-xs text-muted-foreground">
                Clique em qualquer indicador para conferir as linhas e a memória
                de cálculo. Baixas automáticas existentes continuam válidas no
                sistema, mas não comprovam recebimento bancário.
              </p>
              <div className="grid items-start gap-5 lg:grid-cols-[1.35fr_1fr]">
                <section className="surface-card p-5 sm:p-6">
                  <h2 className="text-xl">Como o dinheiro entrou</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Participação sobre {formatBRL(a.received)} recebidos pela
                    baixa no mês.
                  </p>
                  <div className="mt-5 space-y-4">
                    {a.composition.map((c) => (
                      <button
                        key={c.key}
                        className="block w-full text-left"
                        onClick={() =>
                          open(
                            c.label,
                            "Soma dos líquidos recebidos por esta forma no mês. Participação = forma ÷ total recebido × 100.",
                            c.rows,
                            c.value,
                          )
                        }
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                          <span>{c.label}</span>
                          <span className="tabular-nums">
                            {formatBRL(c.value)}{" "}
                            <span className="ml-2 text-xs text-muted-foreground">
                              <Pct value={c.percent} />
                            </span>
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{
                              width: `${Math.max(0, Math.min(100, c.percent ?? 0))}%`,
                            }}
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() =>
                      open(
                        "Pagamentos mistos",
                        "Grupos de lançamento com mais de uma forma de pagamento. São parcelas distintas, não vendas adicionais. A base consultada pode não conter todas as linhas de um grupo histórico.",
                        a.details.mixed,
                      )
                    }
                    className="mt-5 flex items-center gap-2 text-sm text-primary"
                  >
                    <Layers className="h-4 w-4" />
                    {a.mixedGroups} grupos com pagamentos mistos{" "}
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </section>
                <div className="space-y-5">
                  <section className="surface-card p-5 sm:p-6">
                    <h2 className="text-xl">O que ainda pode entrar</h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Estado atual dos títulos, inclusive vendas antigas. Até o
                      horizonte de 24 meses.
                    </p>
                    <button
                      className="mt-5 flex w-full justify-between gap-3 text-left"
                      onClick={() =>
                        open(
                          "Recebíveis abertos",
                          "Soma do líquido de todas as entradas pendentes carregadas, até o fim do horizonte. Vencidos já estão incluídos: nunca some as duas cifras.",
                          a.details.open,
                          a.open,
                        )
                      }
                    >
                      <span>Em aberto, incluindo vencidos</span>
                      <strong className="whitespace-nowrap tabular-nums">
                        {formatBRL(a.open)}
                      </strong>
                    </button>
                    <button
                      className="mt-4 flex w-full justify-between gap-3 text-left text-expense"
                      onClick={() =>
                        open(
                          "Vencidos em aberto",
                          `Entradas ainda pendentes com vencimento anterior a ${formatDate(a.cutoff)}. É um recorte do aberto, não um valor adicional. Estado atual; não reconstrói o fechamento histórico.`,
                          a.details.overdue,
                          a.overdue,
                        )
                      }
                    >
                      <span>
                        Dos quais, vencidos até {formatDate(a.cutoff)}
                      </span>
                      <strong className="whitespace-nowrap tabular-nums">
                        {formatBRL(a.overdue)}
                      </strong>
                    </button>
                    <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
                      Vencido não é recebido. Pagamentos desfeitos permanecem
                      abertos conforme o status atual.
                    </p>
                  </section>
                  <section className="surface-card p-5 sm:p-6">
                    <h2 className="text-xl">Previsto × realizado</h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Mesma base: títulos com vencimento neste mês.
                    </p>
                    <dl className="mt-4 space-y-3 text-sm">
                      <div className="flex justify-between gap-2">
                        <dt>Programação cadastrada</dt>
                        <dd className="tabular-nums">
                          {formatBRL(a.scheduled)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt>Já baixado, até hoje</dt>
                        <dd className="tabular-nums">
                          {formatBRL(a.scheduledReceived)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt>Ainda pendente</dt>
                        <dd className="tabular-nums">
                          {formatBRL(a.scheduledOpen)}
                        </dd>
                      </div>
                    </dl>
                    <p className="mt-4 text-xs text-muted-foreground">
                      Não é orçamento original: é a programação atual. Baixas em
                      outro mês não compõem os recebimentos deste mês.
                    </p>
                  </section>
                </div>
              </div>
              <button
                className="flex w-full items-center gap-3 rounded-xl border border-warning/30 bg-warning/5 p-4 text-left"
                onClick={() =>
                  void navigate({
                    search: (prev) => ({ ...prev, view: "diagnostico" }),
                  })
                }
              >
                <CircleAlert className="h-5 w-5 shrink-0 text-warning" />
                <span className="flex-1 text-sm">
                  <strong>Antes de decidir</strong>
                  <span className="block mt-1 text-muted-foreground">
                    {a.duplicates.length} grupos com possível duplicidade ·{" "}
                    {a.details.missingDates.length} baixas sem data · confira
                    divergências e cobranças.
                  </span>
                </span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}
          {view === "diagnostico" && (
            <div className="space-y-5">
              <section className="surface-card p-6">
                <h2 className="text-xl">Conferência que exige ação</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Diagnósticos da base consultada; nenhuma correção automática
                  ou exclusão.
                </p>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {card(
                    "Possíveis duplicatas",
                    a.details.duplicates.reduce(
                      (s, t) => s + t.gross_amount,
                      0,
                    ),
                    "Linhas diferentes com mesmo paciente, descrição, competência, vencimento, valor, forma e número de parcela. Pode ser coincidência legítima: não removemos nenhuma dos totais.",
                    a.details.duplicates,
                    `${a.duplicates.length} grupos · revisar antes de qualquer ajuste.`,
                  )}
                  {card(
                    "Baixas sem data",
                    a.details.missingDates.reduce(
                      (s, t) => s + t.net_amount,
                      0,
                    ),
                    "Linhas pagas sem data de baixa na base consultada. São excluídas do caixa desta inteligência; não substituímos a data pelo vencimento.",
                    a.details.missingDates,
                    `${a.details.missingDates.length} linhas · completar a informação na origem.`,
                  )}
                  {card(
                    "Baixas com data futura",
                    a.details.futurePaid.reduce((s, t) => s + t.net_amount, 0),
                    "Status pago com data posterior a hoje na base consultada. Não são recebimentos realizados até hoje.",
                    a.details.futurePaid,
                    `${a.details.futurePaid.length} linhas · revisar a data.`,
                  )}
                  <div className="rounded-xl border p-5">
                    <h3 className="font-semibold">
                      Competência × controle informado
                    </h3>
                    {a.informedRevenue === null ? (
                      <p className="mt-3 text-sm text-muted-foreground">
                        Não há faturamento informado neste mês. Não é possível
                        medir a divergência.
                      </p>
                    ) : (
                      <>
                        <p className="mt-3 text-xl tabular-nums">
                          {formatBRL(a.sales - a.informedRevenue)}
                        </p>
                        <p className="mt-2 text-xs text-muted-foreground">
                          Detalhado {formatBRL(a.sales)} menos informado{" "}
                          {formatBRL(a.informedRevenue)}. Confira a composição
                          das vendas; nenhum valor foi substituído.
                        </p>
                      </>
                    )}
                  </div>
                </div>
              </section>
              <section className="surface-card p-6">
                <h2 className="text-xl">Cobranças priorizadas</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Primeiro os vencimentos mais antigos; em empate, o maior
                  valor. Estado atual dos pendentes até {formatDate(a.cutoff)}.
                </p>
                <div className="my-4 grid gap-2 sm:grid-cols-3 xl:grid-cols-5">
                  {agingBuckets(a.collections, a.cutoff).map((b) => (
                    <button
                      key={b.label}
                      className="rounded-xl border p-3 text-left text-xs hover:bg-muted"
                      onClick={() =>
                        open(
                          b.label,
                          "Parcelas ainda pendentes agrupadas pelo vencimento.",
                          b.rows,
                          b.total,
                        )
                      }
                    >
                      {b.label}
                      <strong className="block py-1 text-sm">
                        {formatBRL(b.total)}
                      </strong>
                      {b.rows.length} parcelas
                    </button>
                  ))}
                </div>
                <RowTable rows={a.collections} />
                {a.collections.length > 0 && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Confira a baixa e o extrato antes de cobrar. Nenhuma
                    mensagem será enviada pelo módulo.
                  </p>
                )}
              </section>
              <section className="surface-card p-6">
                <h2 className="text-xl">
                  Seu histórico, não um benchmark inventado
                </h2>
                <p className="mt-3 text-lg">
                  <Pct value={a.comparison.percent} /> de variação nos
                  recebimentos
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Comparação com {formatDate(a.comparison.from)} a{" "}
                  {formatDate(a.comparison.to)}: {formatBRL(a.comparison.prior)}
                  . No mês atual comparamos os mesmos dias. Sem recebimentos
                  anteriores, não há base percentual; mês futuro não tem
                  comparação realizada.
                </p>
                <p className="mt-3 text-xs text-muted-foreground">
                  Variação não prova causa. Revise baixas, calendário de
                  parcelas e competência antes de interpretar queda ou
                  crescimento.
                </p>
              </section>
            </div>
          )}
          {view === "evolucao" && (
            <div className="space-y-5">
              <section className="surface-card p-6">
                <h2 className="text-xl">Evolução dos últimos seis meses</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Competência e caixa lado a lado. Mês atual até hoje; ausência
                  de registro não significa ausência de atividade.
                </p>
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr>
                        {[
                          "Mês",
                          "Vendas",
                          "Recebimentos",
                          "Despesas pagas",
                          "Resultado",
                        ].map((h) => (
                          <th
                            key={h}
                            className="whitespace-nowrap p-3 text-muted-foreground"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {a.history.map((h) => (
                        <tr key={h.month} className="border-t">
                          <th className="whitespace-nowrap p-3 font-normal">
                            {formatMonth(h.month, true)}
                            {!h.recorded && (
                              <span className="block text-xs text-muted-foreground">
                                Sem registros
                              </span>
                            )}
                          </th>
                          {[h.sales, h.received, h.expenses, h.result].map(
                            (n, i) => (
                              <td
                                key={i}
                                className="whitespace-nowrap p-3 tabular-nums"
                              >
                                {formatBRL(n)}
                              </td>
                            ),
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              <section className="surface-card p-6">
                <h2 className="text-xl">
                  Parcelas e contas nos próximos 24 meses
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Somente títulos pendentes já cadastrados. Não estimamos novas
                  vendas, recorrências não lançadas ou saldo inicial.
                </p>
                <p className="mt-3 rounded-lg bg-muted p-3 text-xs">
                  Fluxo projetado = entradas pendentes − saídas pendentes. Não é
                  saldo bancário. Valores vencidos anteriores ao horizonte ficam
                  fora desta programação.
                </p>
                <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {a.projection.map((p) => (
                    <button
                      key={p.month}
                      className="rounded-xl border p-4 text-left hover:border-primary"
                      onClick={() =>
                        open(
                          `Programação · ${formatMonth(p.month, true)}`,
                          "Entradas e saídas ainda pendentes com vencimento neste mês. Diferença = entradas − saídas, sem saldo inicial ou novas vendas.",
                          p.rows,
                          p.result,
                        )
                      }
                    >
                      <span className="text-sm font-semibold">
                        {formatMonth(p.month, true)}
                      </span>
                      <dl className="mt-3 space-y-2 text-xs">
                        <div className="flex justify-between gap-2">
                          <dt>A receber</dt>
                          <dd>{formatBRL(p.received)}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt>A pagar</dt>
                          <dd>{formatBRL(p.expenses)}</dd>
                        </div>
                        <div className="flex justify-between gap-2 border-t pt-2 font-semibold">
                          <dt>Fluxo</dt>
                          <dd>{formatBRL(p.result)}</dd>
                        </div>
                      </dl>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          )}
          {view === "conciliacao" && (
            <IntelligenceReconciliation transactions={reconRows} />
          )}
          {view === "fontes" && (
            <div className="grid items-start gap-5 lg:grid-cols-2">
              <section className="surface-card space-y-4 p-6">
                <h2 className="text-xl">O que esta análise sabe</h2>
                <p className="text-sm">
                  {a.sourceCount} linhas na janela consultada. Vendas e baixas
                  dos seis meses até o período selecionado, títulos vencendo no
                  mês e pendentes até 24 meses depois.
                </p>
                <ul className="list-disc space-y-3 pl-5 text-sm text-muted-foreground">
                  <li>
                    Valores brutos, taxas e líquidos vêm dos registros, sem
                    novas deduções. Competência soma parcelas uma vez.
                  </li>
                  <li>
                    Caixa exige status pago e data de baixa válida até hoje.
                    Vencimento sozinho não comprova pagamento.
                  </li>
                  <li>
                    Aberto usa o status atual. Não reconstrói o que estava
                    aberto em fechamentos históricos.
                  </li>
                  <li>
                    O cadastro não tem eventos estruturados de baixa parcial e
                    estorno. Desfazer baixa tira a linha dos recebimentos e
                    devolve ao aberto; não revela data ou valor histórico do
                    estorno.
                  </li>
                  <li>
                    Pagamentos mistos usam o vínculo de grupo disponível; grupos
                    históricos podem estar incompletos nesta janela.
                  </li>
                  <li>
                    Recebíveis além do horizonte não entram no aberto desta
                    análise. Consultas que excedem 10.000 linhas falham
                    explicitamente, sem totais truncados.
                  </li>
                </ul>
              </section>
              <div className="space-y-5">
                <section className="surface-card p-6">
                  <h2 className="text-xl">Clinicorp Premium</h2>
                  <ClinicorpPanel
                    key={month}
                    month={month}
                    local={a.received}
                  />
                </section>
                <section className="surface-card p-6">
                  <h2 className="text-xl">
                    Produção e acompanhamento comercial
                  </h2>
                  <p className="mt-3 text-sm text-muted-foreground">
                    Os lançamentos disponíveis não identificam o profissional
                    executor, procedimentos realizados, propostas ou etapas
                    comerciais. O cadastro de colaboradores não comprova
                    produção.
                  </p>
                  <p className="mt-3 text-sm text-muted-foreground">
                    Sem essa base, não calculamos produtividade, conversão,
                    metas comerciais ou ranking de dentistas.
                  </p>
                </section>
              </div>
            </div>
          )}
        </>
      )}
      <Dialog
        open={!!detail}
        onOpenChange={(value) => {
          if (!value) setDetail(null);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>{detail?.title}</DialogTitle>
            <DialogDescription>
              {formatMonth(month, true)} · detalhe somente leitura
            </DialogDescription>
          </DialogHeader>
          {detail && (
            <>
              <div className="rounded-xl border bg-muted/40 p-4">
                <h3 className="text-sm font-semibold">Memória de cálculo</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  {detail.formula}
                </p>
                {detail.value !== undefined && (
                  <p className="mt-3 text-2xl font-semibold tabular-nums">
                    {formatBRL(detail.value)}
                  </p>
                )}
              </div>
              <RowTable rows={detail.rows} />
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
function RowTable({ rows }: { rows: Txn[] }) {
  return rows.length === 0 ? (
    <p className="mt-5 rounded-lg border border-dashed p-5 text-sm text-muted-foreground">
      Nenhuma linha nesta base de cálculo.
    </p>
  ) : (
    <details open={rows.length <= 20} className="mt-4">
      <summary className="cursor-pointer text-sm font-medium">
        {rows.length} linhas · detalhar lançamentos
      </summary>
      <div className="mt-3 max-h-96 overflow-auto">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-card">
            <tr>
              {[
                "Paciente / descrição",
                "Competência",
                "Vencimento",
                "Baixa",
                "Forma / situação",
                "Bruto",
                "Taxa",
                "Líquido",
              ].map((h) => (
                <th key={h} className="whitespace-nowrap p-2">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} className="border-t">
                <td className="min-w-44 p-2">
                  <span className="font-semibold">
                    {t.person ?? "Não informado"}
                  </span>
                  <span className="block text-muted-foreground">
                    {t.description} ·{" "}
                    {t.kind === "entrada" ? "Entrada" : "Saída"} · parcela{" "}
                    {t.installment_number}/{t.installment_total}
                  </span>
                  <span className="block break-all text-[10px] text-muted-foreground">
                    {t.id}
                  </span>
                </td>
                <td className="whitespace-nowrap p-2">
                  {formatDate(t.competence_date)}
                </td>
                <td className="whitespace-nowrap p-2">
                  {formatDate(t.due_date)}
                </td>
                <td className="whitespace-nowrap p-2">
                  {t.paid_date ? formatDate(t.paid_date) : "Sem data"}
                </td>
                <td className="p-2">
                  {PAYMENT_LABELS[t.payment_method]} ·{" "}
                  {t.status === "pago" ? "Baixado" : "Em aberto"}
                </td>
                <td className="whitespace-nowrap p-2">
                  {formatBRL(t.gross_amount)}
                </td>
                <td className="whitespace-nowrap p-2">
                  {formatBRL(t.fee_amount)}
                </td>
                <td className="whitespace-nowrap p-2">
                  {formatBRL(t.net_amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function ClinicorpPanel({ month, local }: { month: string; local: number }) {
  const load = useServerFn(readClinicorp);
  const q = useQuery({
    queryKey: ["clinicorp-month", month],
    enabled: true,
    refetchInterval: 900000,
    refetchIntervalInBackground: false,
    staleTime: 300000,
    retry: false,
    gcTime: 0,
    queryFn: () => load({ data: { month } }),
  });
  const d = q.data?.ok ? q.data.totals : null;
  return (
    <div className="mt-4 space-y-4 text-sm">
      <p>
        Consulta automática a cada 15 minutos enquanto esta tela estiver aberta
        e ativa. Os valores ficam separados dos lançamentos da Essencial.
      </p>
      <Button disabled={q.isFetching} onClick={() => void q.refetch()}>
        {q.isFetching
          ? "Consultando…"
          : "Consultar " + formatMonth(month, true)}
      </Button>
      {!q.isFetching && q.data?.ok === false ? (
        <p role="alert">Clinicorp · {q.data.issue}</p>
      ) : q.isError ? (
        <p role="alert">
          Consulta indisponível. Verifique as credenciais e a unidade no
          servidor. Os totais locais continuam disponíveis.
        </p>
      ) : d && !q.isFetching && d.month === month ? (
        <div className="space-y-2">
          <p className="text-xs">
            Consulta concluída em{" "}
            {new Date(q.dataUpdatedAt).toLocaleString("pt-BR", {
              timeZone: "America/Sao_Paulo",
            })}{" "}
            (Brasília)
          </p>
          <p>Entradas Clinicorp · {formatBRL(d.income)}</p>
          <p>Baixas líquidas locais · {formatBRL(local)}</p>
          <p>Diferença a conferir · {formatBRL(d.income - local)}</p>
          <p>Saídas Clinicorp · {formatBRL(d.expenses)}</p>
          <p>Entradas previstas · {formatBRL(d.forecast)}</p>
          <p>Pagamentos informados · {formatBRL(d.payments)}</p>
          <p>Débitos informados · {formatBRL(d.debit)}</p>
          <small>
            Não some os dois relatórios. Confirme taxas, datas e critérios de
            baixa antes de interpretar diferenças.
          </small>
        </div>
      ) : null}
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
          <p>Resultado registrado pelas baixas · {formatBRL(actual)}</p>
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
