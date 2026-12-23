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
      throw new ClinicorpIssue(
        "ID externo e atualização válidos são obrigatórios.",
      );
    const prior = byId.get(record.externalId);
    if (
      prior &&
      prior.updatedAt === record.updatedAt &&
      JSON.stringify(prior.payload) !== JSON.stringify(record.payload)
    )
      throw new ClinicorpIssue("Conflito de versão no ID externo.");
    if (!prior || Date.parse(record.updatedAt) > Date.parse(prior.updatedAt))
      byId.set(record.externalId, record);
  }
  return [...byId.values()];
}

import { monthRange } from "./finance";

export class ClinicorpIssue extends Error {}
export async function clinicorpTotals(
  month: string,
  env: Record<string, string | undefined>,
  request: typeof fetch = fetch,
) {
  const {
    CLINICORP_USER: rawUser,
    CLINICORP_TOKEN: rawToken,
    CLINICORP_SUBSCRIBER_ID: configuredSubscriber,
    CLINICORP_BUSINESS_ID: configuredBusiness,
  } = env;
  const user = rawUser?.trim(),
    token = rawToken?.trim();
  if (!user || !token)
    throw new ClinicorpIssue(
      "O servidor não recebeu as duas credenciais do Clinicorp.",
    );
  if (
    user === token ||
    user.includes(":") ||
    [user, token].some((v) => /^[*•]+$|[\r\n]/.test(v))
  )
    throw new ClinicorpIssue(
      "Confira os campos no cofre do projeto. Use Copiar usuário e Copiar token separadamente no Clinicorp.",
    );
  const subscriber = (configuredSubscriber || user.split("@").pop())?.trim();
  if (!subscriber || !/^[a-zA-Z0-9_.-]+$/.test(subscriber))
    throw new ClinicorpIssue("Confira o identificador do assinante.");
  const { start: from, end: to } = monthRange(month);
  const get = async (
    path: string,
    query: Record<string, string>,
  ): Promise<unknown> => {
    try {
      const response = await request(
        "https://api.clinicorp.com/rest/v1/" +
          path +
          "?" +
          new URLSearchParams(query),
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
      if (response.status === 401)
        throw new ClinicorpIssue(
          "O Clinicorp recusou o usuário ou o token da API (HTTP 401). Confira o par de credenciais em Gerenciar Assinatura → Acesso Externo e integrações.",
        );
      if (!response.ok)
        throw new ClinicorpIssue(
          path +
            " · HTTP " +
            response.status +
            " · " +
            ([401, 403].includes(response.status)
              ? "Confira o acesso da API."
              : response.status === 429
                ? "Limite de consultas atingido."
                : "O Clinicorp não concluiu a consulta."),
        );
      return await response.json();
    } catch (e) {
      if (e instanceof ClinicorpIssue) throw e;
      throw new ClinicorpIssue(
        path +
          " · " +
          (e instanceof SyntaxError
            ? "Resposta sem JSON válido."
            : e instanceof Error && e.name === "TimeoutError"
              ? "Tempo de espera esgotado."
              : "Falha na comunicação com o Clinicorp."),
      );
    }
  };
  let business = configuredBusiness;
  if (!business) {
    const list = await get("business/list", { subscriber_id: subscriber });
    if (!Array.isArray(list))
      throw new ClinicorpIssue("Formato da lista de clínicas não reconhecido.");
    if (!list.length)
      throw new ClinicorpIssue(
        "Nenhuma unidade encontrada. Confira o identificador do assinante.",
      );
    if (list.length !== 1)
      throw new ClinicorpIssue(
        "Defina o ID da clínica para consultar apenas uma unidade.",
      );
    business = String(list[0]?.id);
  }
  if (!/^[1-9]\d*$/.test(business))
    throw new ClinicorpIssue("Unidade inválida.");
  const params = { subscriber_id: subscriber, business_id: business, from, to };
  const read = async (path: "list_cash_flow" | "list_payments") => {
    const data = await get("financial/" + path, params);
    const row = Array.isArray(data) && data.length === 1 ? data[0] : data;
    if (!row || typeof row !== "object" || Array.isArray(row) || "Error" in row)
      throw new ClinicorpIssue(
        path +
          " · " +
          (Array.isArray(data)
            ? "Quantidade de registros recebidos: " + data.length
            : "Formato de resposta não reconhecido."),
      );
    return (key: string): number => {
      const value = (row as Record<string, unknown>)[key];
      if (
        typeof value === "string" &&
        /^-?\d+(\.\d+)?$/.test(value) &&
        Number.isFinite(Number(value))
      )
        return Number(value);
      if (typeof value !== "number" || !Number.isFinite(value))
        throw new ClinicorpIssue(
          path + " · Valor ausente ou inválido em " + key,
        );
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
  } catch (e) {
    if (e instanceof ClinicorpIssue) throw e;
    throw new ClinicorpIssue(
      "Não foi possível validar os totais da unidade. Confira o acesso e o formato da resposta.",
    );
  }
}
