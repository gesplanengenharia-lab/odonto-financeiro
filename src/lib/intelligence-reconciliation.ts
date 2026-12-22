import type { Txn } from "./finance";
export type LocalCell = string | number | boolean | Date | null;
export type LocalMapping = {
  date: number;
  amount: number;
  reference: number;
  method: number;
};
export function parseLocalCSV(text: string): LocalCell[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const first = clean.split(/\r?\n/)[0] ?? "";
  const separator = first.includes(";") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (c === '"') {
      if (quoted && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === separator && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((v) => v.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (quoted) throw new Error("CSV com aspas não fechadas.");
  row.push(cell);
  if (row.some((v) => v.trim())) rows.push(row);
  return rows;
}
function localDate(value: LocalCell | undefined) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const text = String(value ?? "").trim();
  const br = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const iso = br ? `${br[3]}-${br[2]}-${br[1]}` : text;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(iso) ||
    !Number.isFinite(Date.parse(iso)) ||
    new Date(iso).toISOString().slice(0, 10) !== iso
  )
    throw new Error("Data inválida");
  return iso;
}
function localAmount(value: LocalCell | undefined) {
  if (value === null || value === undefined || String(value).trim() === "")
    throw new Error("Valor ausente");
  const text = String(value).replace(/R\$|\s/g, "");
  const result =
    typeof value === "number"
      ? value
      : Number(
          text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : text,
        );
  if (!Number.isFinite(result)) throw new Error("Valor inválido");
  return Math.round(result * 100) / 100;
}
export function reconcileLocal(
  rows: LocalCell[][],
  mapping: LocalMapping,
  transactions: Txn[],
) {
  const seen = new Set<string>();
  const used = new Set<string>();
  return rows.map((row, index) => {
    try {
      const date = localDate(row[mapping.date]);
      const amount = localAmount(row[mapping.amount]);
      const reference =
        mapping.reference >= 0
          ? String(row[mapping.reference] ?? "").trim()
          : "";
      const method =
        mapping.method >= 0
          ? String(row[mapping.method] ?? "")
              .trim()
              .toLowerCase()
          : "";
      const key = JSON.stringify([date, amount, reference, method]);
      const base = { line: index + 2, date, amount, reference };
      if (seen.has(key))
        return {
          ...base,
          status: "Possível duplicata no arquivo",
          transactionId: null,
        };
      seen.add(key);
      if (amount < 0)
        return {
          ...base,
          status: "Saída ou estorno · revisar histórico",
          transactionId: null,
        };
      const candidates = transactions.filter((t) =>
        reference
          ? t.id === reference
          : t.status === "pago" &&
            t.paid_date === date &&
            Math.round(
              (t.kind === "entrada" ? t.net_amount : -t.gross_amount) * 100,
            ) === Math.round(amount * 100) &&
            (!method || t.payment_method === method),
      );
      if (candidates.length > 1)
        return {
          ...base,
          status: "Correspondência ambígua",
          transactionId: null,
        };
      const t = candidates[0];
      if (!t)
        return {
          ...base,
          status: "Sem correspondência nesta base",
          transactionId: null,
        };
      if (used.has(t.id))
        return {
          ...base,
          status: "Mesmo lançamento em mais de uma linha · revisar",
          transactionId: t.id,
        };
      used.add(t.id);
      const expected = t.kind === "entrada" ? t.net_amount : -t.gross_amount;
      const status =
        t.status !== "pago"
          ? "Lançamento sem baixa"
          : amount !== expected
            ? amount > 0 && amount < expected
              ? "Possível baixa parcial · revisar"
              : "Valor divergente"
            : t.paid_date !== date
              ? "Data de baixa divergente"
              : "Compatível · não gravado";
      return { ...base, status, transactionId: t.id };
    } catch (error) {
      return {
        line: index + 2,
        date: "",
        amount: null,
        reference: "",
        status: error instanceof Error ? error.message : "Linha inválida",
        transactionId: null,
      };
    }
  });
}
