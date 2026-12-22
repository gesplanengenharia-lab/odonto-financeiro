import { useState } from "react";
import { Upload, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatBRL, type Txn } from "@/lib/finance";
import {
  parseLocalCSV,
  reconcileLocal,
  type LocalCell,
  type LocalMapping,
} from "@/lib/intelligence-reconciliation";

export function IntelligenceReconciliation({
  transactions,
}: {
  transactions: Txn[];
}) {
  const [data, setData] = useState<LocalCell[][]>([]);
  const [mapping, setMapping] = useState<LocalMapping>({
    date: -1,
    amount: -1,
    reference: -1,
    method: -1,
  });
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<ReturnType<
    typeof reconcileLocal
  > | null>(null);
  async function read(file: File) {
    setLoading(true);
    setError("");
    setPreview(null);
    setData([]);
    setName(file.name);
    try {
      if (file.size > 2 * 1024 * 1024)
        throw new Error("Use um arquivo de até 2 MB.");
      let rows: LocalCell[][];
      if (/\.csv$/i.test(file.name)) rows = parseLocalCSV(await file.text());
      else if (/\.xlsx$/i.test(file.name)) {
        const { readSheet: readExcel } =
          await import("read-excel-file/browser");
        rows = (await readExcel(file, 1)).map((row) =>
          row.map((cell: unknown): LocalCell => {
            if (
              cell === null ||
              cell instanceof Date ||
              typeof cell === "string" ||
              typeof cell === "boolean" ||
              typeof cell === "number"
            )
              return cell;
            throw new Error("Célula inválida");
          }),
        );
      } else throw new Error("Selecione CSV ou XLSX.");
      if (rows.length < 2 || rows.length > 5001)
        throw new Error(
          "Use um cabeçalho e de 1 a 5.000 linhas. No XLSX, a primeira planilha é lida.",
        );
      setData(rows);
      setMapping({ date: -1, amount: -1, reference: -1, method: -1 });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Não foi possível abrir o arquivo.",
      );
    } finally {
      setLoading(false);
    }
  }
  const headers = data[0] ?? [];
  return (
    <section
      className="surface-card space-y-5 p-5 sm:p-6"
      aria-label="Conciliação local"
    >
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-1 h-5 w-5 shrink-0 text-primary" />
        <div>
          <h2 className="text-xl">Conferir extrato sem gravar</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            CSV ou XLSX fica apenas nesta tela. Nada é enviado, salvo ou marcado
            como conciliado. Primeira planilha, até 2 MB e 5.000 linhas.
          </p>
        </div>
      </div>
      <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-primary/40 bg-primary/5 p-5">
        <Upload className="h-5 w-5 text-primary" />
        <span className="text-sm font-medium">
          Selecionar extrato CSV ou XLSX
          <input
            aria-label="Selecionar extrato CSV ou XLSX"
            type="file"
            accept=".csv,.xlsx"
            className="mt-2 block w-full text-xs"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void read(file);
            }}
          />
        </span>
      </label>
      {loading && <p role="status">Lendo arquivo local…</p>}
      {error && (
        <p role="alert" className="text-expense">
          {error}
        </p>
      )}
      {data.length > 0 && (
        <>
          <p className="text-sm">
            {name} · {data.length - 1} linhas. Valores negativos representam
            saídas ou estornos; revise a classificação.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ["date", "Data"],
                ["amount", "Valor"],
                ["reference", "ID do lançamento (opcional)"],
                ["method", "Forma (opcional)"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="text-sm">
                {label}
                <select
                  aria-label={label}
                  className="mt-1 w-full rounded-lg border border-input bg-background p-2"
                  value={mapping[key]}
                  onChange={(e) => {
                    setMapping({ ...mapping, [key]: Number(e.target.value) });
                    setPreview(null);
                  }}
                >
                  <option value={-1}>Selecionar coluna</option>
                  {headers.map((h, i) => (
                    <option key={i} value={i}>
                      {String(h ?? `Coluna ${i + 1}`)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Sem ID interno, a comparação exige data de baixa e valor exatos. A
            forma opcional usa dinheiro, pix, debito, credito, boleto,
            transferencia ou cheque. Duplicatas e correspondências ambíguas
            exigem revisão humana.
          </p>
          <Button
            disabled={
              mapping.date < 0 ||
              mapping.amount < 0 ||
              mapping.date === mapping.amount
            }
            onClick={() =>
              setPreview(reconcileLocal(data.slice(1), mapping, transactions))
            }
          >
            Gerar prévia local
          </Button>
          <details className="rounded-lg border p-3">
            <summary className="cursor-pointer text-sm">
              Ver primeiras linhas do arquivo
            </summary>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr>
                    {headers.map((h, i) => (
                      <th className="p-2" key={i}>
                        {String(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.slice(1, 6).map((row, i) => (
                    <tr key={i}>
                      {row.map((cell, j) => (
                        <td className="p-2" key={j}>
                          {String(cell ?? "")}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
      {preview && (
        <div role="status">
          <p className="mb-3 text-sm font-semibold">
            Prévia pronta · {preview.length} linhas · nenhuma gravação
          </p>
          <p className="mb-3 text-xs text-muted-foreground">
            Comparação com as baixas do mês selecionado e os recebíveis abertos
            carregados. Sem correspondência não significa ausência em todo o
            sistema.
          </p>
          <div className="max-h-96 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-card">
                <tr>
                  <th className="p-2">Linha</th>
                  <th className="p-2">Data</th>
                  <th className="p-2">Valor</th>
                  <th className="p-2">Diagnóstico</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((row) => (
                  <tr key={row.line} className="border-t">
                    <td className="p-2">{row.line}</td>
                    <td className="p-2">{row.date || "—"}</td>
                    <td className="whitespace-nowrap p-2">
                      {row.amount === null ? "—" : formatBRL(row.amount)}
                    </td>
                    <td className="p-2">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
