import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileCheck2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  formatBRL,
  formatMonth,
  parseInformedRevenue,
  revenueReconciliation,
} from "@/lib/finance";
import { myAccessQuery } from "@/lib/queries";
import {
  monthlyRevenueControlQuery,
  saveMonthlyRevenueControl,
  type MonthlyRevenueControl,
} from "@/lib/revenue-control-queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const decimalDraft = (value: number) => value.toFixed(2).replace(".", ",");

export function RevenueControl({ month, detailedRevenue }: { month: string; detailedRevenue: number }) {
  const qc = useQueryClient();
  const control = useQuery(monthlyRevenueControlQuery(month));
  const access = useQuery(myAccessQuery());
  const [editing, setEditing] = useState(false);
  const [before, setBefore] = useState<MonthlyRevenueControl | null>(null);
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const canEdit = access.data?.roles.includes("admin") ?? false;

  const save = useMutation({
    mutationFn: async () => {
      const permission = await qc.fetchQuery({ ...myAccessQuery(), staleTime: 0 });
      if (!permission.roles.includes("admin"))
        throw new Error("Apenas administradores podem editar o faturamento informado.");
      const parsed = parseInformedRevenue(amount);
      if (parsed === null) throw new Error("Informe um valor válido, inclusive se for zero.");
      await saveMonthlyRevenueControl(month, parsed, notes, before);
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["monthly-revenue-control", month] });
      setEditing(false);
      toast.success("Controle de faturamento salvo.");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar o controle."),
  });

  function open() {
    setBefore(control.data ?? null);
    setAmount(control.data ? decimalDraft(control.data.informed_revenue) : "");
    setNotes(control.data?.notes ?? "");
    setEditing(true);
  }

  if (control.isPending)
    return (
      <section className="surface-card p-4 text-sm text-muted-foreground" role="status">
        Carregando conferência de faturamento…
      </section>
    );
  if (control.isError)
    return (
      <section className="surface-card p-4" role="alert">
        <p className="text-sm font-semibold">Não foi possível carregar o controle informado.</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Os indicadores detalhados continuam inalterados; nenhuma divergência foi calculada.
        </p>
        <Button className="mt-3" size="sm" variant="outline" onClick={() => void control.refetch()}>
          Tentar novamente
        </Button>
      </section>
    );
  if (!control.data && !canEdit) return null;

  const result = revenueReconciliation(control.data?.informed_revenue, detailedRevenue);

  return (
    <section aria-labelledby="revenue-control-title" className="surface-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 id="revenue-control-title" className="text-sm font-semibold">
              Conferência de faturamento
            </h2>
            {control.data && result.status !== "matched" && (
              <span className="rounded-full bg-warning/10 px-2 py-0.5 text-[11px] font-semibold text-warning">
                Conferência pendente
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Controle externo × vendas detalhadas · {formatMonth(month, true)}
          </p>
        </div>
        {canEdit && !editing && (
          <Button size="sm" variant="outline" onClick={open}>
            {control.data ? <Pencil className="mr-2 h-3.5 w-3.5" /> : <Plus className="mr-2 h-3.5 w-3.5" />}
            {control.data ? "Editar controle" : "Informar faturamento"}
          </Button>
        )}
      </div>

      {editing ? (
        <form
          className="mt-4 grid gap-3 border-t border-border pt-4 lg:grid-cols-[minmax(180px,0.5fr)_1.5fr_auto] lg:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            if (!save.isPending) save.mutate();
          }}
        >
          <div>
            <Label htmlFor="informed-revenue">Faturamento informado (R$)</Label>
            <Input
              id="informed-revenue"
              className="mt-2"
              inputMode="decimal"
              placeholder="0,00"
              required
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              disabled={save.isPending}
            />
          </div>
          <div>
            <Label htmlFor="informed-revenue-notes">Observação</Label>
            <Textarea
              id="informed-revenue-notes"
              className="mt-2 min-h-9"
              rows={1}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              disabled={save.isPending}
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={save.isPending}>
              {save.isPending ? "Salvando…" : "Salvar controle"}
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={save.isPending} onClick={() => setEditing(false)}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : !control.data ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Nenhum faturamento informado para este mês. Nenhuma diferença foi calculada.
        </p>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-muted/45 p-3">
              <p className="text-xs text-muted-foreground">Faturamento informado</p>
              <p className="tabular mt-1 text-lg font-semibold">{formatBRL(result.informed ?? 0)}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">Controle externo</p>
            </div>
            <div className="rounded-lg bg-muted/45 p-3">
              <p className="text-xs text-muted-foreground">Vendas detalhadas no sistema</p>
              <p className="tabular mt-1 text-lg font-semibold">{formatBRL(result.detailed)}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">Lançamentos por competência</p>
            </div>
            <div className="rounded-lg bg-muted/45 p-3">
              {result.status === "matched" ? (
                <>
                  <p className="flex items-center gap-1 text-xs text-income">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Totais coincidentes
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Isso não comprova conciliação item a item.
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground">
                    {result.status === "missing_detail" ? "Falta detalhar no sistema" : "Divergência · sistema acima do informado"}
                  </p>
                  <p className="tabular mt-1 text-lg font-semibold text-warning">
                    {formatBRL(Math.abs(result.difference ?? 0))}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {result.status === "missing_detail"
                      ? "Total informado menos vendas detalhadas"
                      : "Vendas detalhadas excedem o controle informado"}
                  </p>
                </>
              )}
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            {result.status === "system_excess"
              ? "Revise a competência e a origem dos lançamentos que excedem o controle; nenhum valor foi ajustado. "
              : "Este controle não altera caixa, recebíveis, inadimplência, DRE, margem ou metas. Os indicadores dependem dos lançamentos detalhados. "}
            {control.data.notes && <span className="mt-1 block"><strong>Observação:</strong> {control.data.notes}</span>}
          </p>
        </>
      )}
    </section>
  );
}
