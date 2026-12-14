import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { validateInformedRevenue } from "./finance";

export type MonthlyRevenueControl = {
  id: string;
  month: string;
  informed_revenue: number;
  notes: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
};

export const monthlyRevenueControlQuery = (month: string) =>
  queryOptions({
    queryKey: ["monthly-revenue-control", month],
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase
        .from("monthly_revenue_controls")
        .select("*")
        .eq("month", month + "-01")
        .abortSignal(signal)
        .maybeSingle();
      if (error) throw error;
      return data
        ? ({ ...data, informed_revenue: Number(data.informed_revenue) } as MonthlyRevenueControl)
        : null;
    },
  });

export async function saveMonthlyRevenueControl(
  month: string,
  informedRevenue: number,
  notes: string,
  before: MonthlyRevenueControl | null,
) {
  const value = validateInformedRevenue(informedRevenue);
  const payload = { informed_revenue: value, notes: notes.trim() || null };
  const competence = month + "-01";
  if (before && before.month !== competence)
    throw new Error("O controle aberto pertence a outro mês. Atualize antes de salvar.");

  const result = before
    ? await supabase
        .from("monthly_revenue_controls")
        .update(payload)
        .eq("id", before.id)
        .eq("month", competence)
        .eq("version", before.version)
        .select("id")
    : await supabase
        .from("monthly_revenue_controls")
        .insert({ ...payload, month: competence })
        .select("id");

  if (result.error?.code === "23505")
    throw new Error("Outro administrador já informou o faturamento deste mês. Atualize para conferir.");
  if (result.error) throw result.error;
  if (!result.data?.length)
    throw new Error("O controle mudou enquanto você editava. Atualize antes de salvar.");
}
