import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { clinicorpTotals, ClinicorpIssue } from "./clinicorp-readonly.server";
export const readClinicorp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) }),
  )
  .handler(async ({ context, data }) => {
    const roles = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (roles.error || !roles.data?.some((r) => r.role === "admin"))
      throw new Error("Acesso restrito à administração.");
    const { data: reports, error: reportError } = await context.supabase
      .from("clinicorp_monthly_reports")
      .select("*")
      .order("period", { ascending: false })
      .limit(120);
    const report =
      reports?.find((r) => r.period === data.month + "-01") ?? null;
    const history = {
      report,
      year: (reports ?? [])
        .filter(
          (r) =>
            r.period.slice(0, 4) === data.month.slice(0, 4) &&
            r.unit_name === (report ?? reports?.[0])?.unit_name,
        )
        .reverse(),
      available: (reports ?? []).map((r) => r.period.slice(0, 7)),
      historyError: !!reportError,
    };
    try {
      return {
        ...history,
        ok: true as const,
        totals: await clinicorpTotals(data.month, process.env),
      };
    } catch (e) {
      return {
        ...history,
        ok: false as const,
        issue:
          e instanceof ClinicorpIssue ? e.message : "Falha de comunicação.",
      };
    }
  });
