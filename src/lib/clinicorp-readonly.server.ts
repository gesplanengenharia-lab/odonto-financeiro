export interface ClinicorpReadRecord {
  externalId: string;
  updatedAt: string;
  payload: Readonly<Record<string, unknown>>;
}
export function deduplicateClinicorp(records: ClinicorpReadRecord[]) {
  const byId = new Map<string, ClinicorpReadRecord>();
  for (const record of records) {
    if (
      !record.externalId.trim() ||
      !Number.isFinite(Date.parse(record.updatedAt))
    )
      throw new Error("ID externo e atualização válidos são obrigatórios.");
    const prior = byId.get(record.externalId);
    if (
      prior &&
      prior.updatedAt === record.updatedAt &&
      JSON.stringify(prior.payload) !== JSON.stringify(record.payload)
    )
      throw new Error("Conflito de versão no ID externo.");
    if (!prior || Date.parse(record.updatedAt) > Date.parse(prior.updatedAt))
      byId.set(record.externalId, record);
  }
  return [...byId.values()];
}

import { monthRange } from "./finance";

export async function clinicorpTotals(
  month: string,
  env: Record<string, string | undefined>,
  request: typeof fetch = fetch,
) {
  const {
    CLINICORP_USER: user,
    CLINICORP_TOKEN: token,
    CLINICORP_SUBSCRIBER_ID: subscriber,
    CLINICORP_BUSINESS_ID: business,
  } = env;
  if (!user || !token || !subscriber || !business || !/^\d+$/.test(business))
    throw new Error(
      "Configure as credenciais e os IDs da unidade no servidor.",
    );
  const { start: from, end: to } = monthRange(month);
  const params = new URLSearchParams({
    subscriber_id: subscriber,
    business_id: business,
    from,
    to,
  });
  const read = async (path: "list_cash_flow" | "list_payments") => {
    const response = await request(
      "https://api.clinicorp.com/rest/v1/financial/" + path + "?" + params,
      {
        method: "GET",
        headers: {
          Authorization: "Basic " + btoa(user + ":" + token),
          Accept: "application/json",
        },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!response.ok) throw new Error("Consulta indisponível");
    const data: unknown = await response.json();
    const row = Array.isArray(data) && data.length === 1 ? data[0] : data;
    if (!row || typeof row !== "object" || Array.isArray(row) || "Error" in row)
      throw new Error("Resposta inesperada");
    return (key: string): number => {
      const value = (row as Record<string, unknown>)[key];
      if (typeof value !== "number" || !Number.isFinite(value))
        throw new Error("Valor inválido");
      return value;
    };
  };
  try {
    const cash = await read("list_cash_flow");
    const payments = await read("list_payments");
    return {
      month,
      income: cash("in"),
      expenses: cash("out"),
      forecast: cash("in_forecast"),
      payments: payments("totalPaymentsAmount"),
      debit: payments("totalDebitAmount"),
    };
  } catch {
    throw new Error(
      "Não foi possível validar os totais da unidade. Confira o acesso e o formato da resposta.",
    );
  }
}
