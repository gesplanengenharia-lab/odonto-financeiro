import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  addMonths,
  financialIntelligence,
  monthKey,
  monthRange,
  todayISO,
  type Txn,
} from "./finance";

export async function loadIntelligence(
  db: SupabaseClient<Database>,
  userId: string,
  month: string,
) {
  const { data: roles, error: roleError } = await db
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);
  if (roleError || !roles?.some((r) => r.role === "admin"))
    throw new Error("Sem permissão para visualizar informações gerenciais.");
  const { start, end } = monthRange(month);
  const from = addMonths(start, -5);
  const projectionEnd = monthRange(monthKey(addMonths(start, 24))).end;
  const scope = `and(competence_date.gte.${from},competence_date.lte.${end}),and(status.eq.pago,paid_date.gte.${from},paid_date.lte.${end}),and(status.eq.pago,paid_date.is.null),and(status.eq.pendente,due_date.lte.${projectionEnd}),and(due_date.gte.${start},due_date.lte.${end})`;
  const rows: Txn[] = [];
  // Bounded analysis window, keyset paging: never assume a short page is the last one.
  let last: string | undefined;
  for (;;) {
    let q = db
      .from("transactions")
      .select("*")
      .or(scope)
      .order("id")
      .limit(500);
    if (last) q = q.gt("id", last);
    const { data, error } = await q;
    if (error)
      throw new Error(
        "Não foi possível ler os lançamentos. Nenhum total foi calculado.",
      );
    if (!data?.length) break;
    if (rows.length + data.length > 10000)
      throw new Error(
        "Esta análise excede 10.000 registros. É necessário ampliar a agregação no banco antes de exibir totais.",
      );
    rows.push(
      ...data.map(
        (t) =>
          ({
            ...t,
            gross_amount: Number(t.gross_amount),
            net_amount: Number(t.net_amount),
            fee_amount: Number(t.fee_amount),
          }) as Txn,
      ),
    );
    last = data[data.length - 1]?.id;
  }
  const control = await db
    .from("monthly_revenue_controls")
    .select("informed_revenue")
    .eq("month", start)
    .maybeSingle();
  if (control.error)
    throw new Error(
      "Não foi possível conferir o faturamento informado. Tente novamente.",
    );
  const analysis = financialIntelligence(rows, month, todayISO());
  return {
    ...analysis,
    informedRevenue: control.data
      ? Number(control.data.informed_revenue)
      : null,
    sourceCount: rows.length,
  };
}
