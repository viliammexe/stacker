"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CheckCircle2, FileSpreadsheet, TriangleAlert, Upload } from "lucide-react";

import { importTransactions, type ImportSummary } from "@/app/actions/import";
import { parseCsv, type ParsedCsv } from "@/lib/csv/parse";
import { guessMapping, mapRows, type ColumnMapping } from "@/lib/csv/mapping";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/field";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

type Step = "pick" | "map" | "done";

/**
 * Three steps: choose a file, confirm the column mapping, import.
 *
 * Parsing happens in the browser so the mapping step can preview real parsed
 * values — the point of the preview is to catch a `MM/DD` vs `DD/MM` misread
 * *before* 300 wrong rows land in the database, which a server round trip per
 * tweak would make too slow to bother with.
 */
export function CsvImporter({
  accounts,
  locale,
}: {
  accounts: { id: string; name: string; currency: string }[];
  locale: Locale;
}) {
  const t = useTranslations("import");
  const tc = useTranslations("common");
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>("pick");
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState<ParsedCsv | null>(null);
  const [mapping, setMapping] = useState<Partial<ColumnMapping>>({});
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const account = accounts.find((a) => a.id === accountId);

  async function onFile(file: File) {
    setError(null);
    // Bank exports from Windows are often Windows-1250, not UTF-8. Decode as
    // UTF-8 first and fall back when the result contains replacement chars,
    // which is what mangles "Nákup" into "N?kup".
    const buffer = await file.arrayBuffer();
    let text = new TextDecoder("utf-8").decode(buffer);
    if (text.includes("�")) {
      text = new TextDecoder("windows-1250").decode(buffer);
    }

    const result = parseCsv(text);
    if (result.rows.length === 0) {
      setError(t("errorEmpty"));
      return;
    }

    setFileName(file.name);
    setParsed(result);
    setMapping(guessMapping(result.headers));
    setStep("map");
  }

  const preview = useMemo(() => {
    if (!parsed || !isComplete(mapping)) return null;
    return mapRows(parsed.rows.slice(0, 6), mapping);
  }, [parsed, mapping]);

  const fullResult = useMemo(() => {
    if (!parsed || !isComplete(mapping)) return null;
    return mapRows(parsed.rows, mapping);
  }, [parsed, mapping]);

  function onImport() {
    if (!parsed || !isComplete(mapping) || !accountId) return;
    setError(null);
    startTransition(async () => {
      const result = await importTransactions({
        accountId,
        mapping,
        rows: parsed.rows,
      });
      if (!result.ok) {
        setError(t(`errors.${result.error}`, { fallback: tc("error") }));
        return;
      }
      setSummary(("summary" in result && result.summary) || null);
      setStep("done");
      router.refresh();
    });
  }

  if (step === "done") {
    return (
      <Card className="animate-settle">
        <CardContent className="py-8 text-center">
          <span
            aria-hidden
            className="bg-accent-wash text-primary mx-auto flex size-12 items-center justify-center rounded-xl"
          >
            <CheckCircle2 className="size-6" />
          </span>
          <p className="mt-4 text-lg font-semibold">{t("doneTitle")}</p>
          <p className="text-muted-foreground mt-1 text-sm">
            {t("doneBody", {
              imported: summary?.imported ?? 0,
              categorized: summary?.categorized ?? 0,
            })}
          </p>
          {(summary?.duplicates ?? 0) > 0 && (
            <p className="text-muted-foreground mt-1 text-sm">
              {t("doneDuplicates", { count: summary!.duplicates })}
            </p>
          )}
          {(summary?.failed ?? 0) > 0 && (
            <p className="text-muted-foreground mt-1 text-sm">
              {t("doneFailed", { count: summary!.failed })}
            </p>
          )}
          <div className="mt-6 flex justify-center gap-3">
            <Button onClick={() => router.push("/")}>{t("seeForecast")}</Button>
            <Button
              variant="outline"
              onClick={() => {
                setStep("pick");
                setParsed(null);
                setSummary(null);
              }}
            >
              {t("importAnother")}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (step === "pick" || !parsed) {
    return (
      <Card>
        <CardContent className="py-10">
          <div
            className="border-input hover:border-primary/50 hover:bg-accent-wash/40 flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed p-8 text-center transition-colors"
            onClick={() => inputRef.current?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const file = event.dataTransfer.files[0];
              if (file) void onFile(file);
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                inputRef.current?.click();
              }
            }}
          >
            <span aria-hidden className="text-muted-foreground">
              <Upload className="size-8" />
            </span>
            <p className="mt-4 font-medium">{t("dropTitle")}</p>
            <p className="text-muted-foreground mt-1 text-sm">{t("dropBody")}</p>
          </div>

          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv,text/plain"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void onFile(file);
            }}
          />

          {error && (
            <p role="alert" className="text-critical mt-4 text-center text-sm">
              {error}
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-5">
          <div className="flex items-center gap-3">
            <FileSpreadsheet className="text-muted-foreground size-5" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{fileName}</p>
              <p className="text-muted-foreground text-xs">
                {t("fileSummary", {
                  rows: parsed.rows.length,
                  columns: parsed.headers.length,
                  delimiter:
                    parsed.delimiter === "\t" ? "tab" : parsed.delimiter,
                })}
              </p>
            </div>
          </div>

          <Field label={t("account")} htmlFor="accountId">
            <Select
              name="accountId"
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.currency})
                </option>
              ))}
            </Select>
          </Field>

          <div className="grid gap-4 sm:grid-cols-3">
            <ColumnSelect
              label={t("columnDate")}
              value={mapping.date}
              headers={parsed.headers}
              onChange={(index) => setMapping((m) => ({ ...m, date: index }))}
            />
            <ColumnSelect
              label={t("columnAmount")}
              value={mapping.amount}
              headers={parsed.headers}
              onChange={(index) => setMapping((m) => ({ ...m, amount: index }))}
            />
            <ColumnSelect
              label={t("columnDescription")}
              value={mapping.description}
              headers={parsed.headers}
              onChange={(index) =>
                setMapping((m) => ({ ...m, description: index }))
              }
            />
            <ColumnSelect
              label={t("columnAmountOut")}
              value={mapping.amountOut}
              headers={parsed.headers}
              optional
              optionalLabel={t("columnNone")}
              onChange={(index) => setMapping((m) => ({ ...m, amountOut: index }))}
            />
            <ColumnSelect
              label={t("columnMerchant")}
              value={mapping.merchant}
              headers={parsed.headers}
              optional
              optionalLabel={t("columnNone")}
              onChange={(index) => setMapping((m) => ({ ...m, merchant: index }))}
            />
          </div>
        </CardContent>
      </Card>

      {preview && (
        <Card>
          <CardContent className="space-y-3">
            <p className="text-sm font-medium">{t("previewTitle")}</p>
            <p className="text-muted-foreground text-xs">{t("previewHint")}</p>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-muted-foreground border-border border-b text-left text-xs">
                    <th className="py-2 pr-4 font-medium">{t("columnDate")}</th>
                    <th className="py-2 pr-4 font-medium">
                      {t("columnDescription")}
                    </th>
                    <th className="py-2 text-right font-medium">
                      {t("columnAmount")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-border divide-y">
                  {preview.rows.map((row, index) => (
                    <tr key={index}>
                      <td className="tabular py-2 pr-4 whitespace-nowrap">
                        {formatDate(row.postedOn, locale)}
                      </td>
                      <td className="max-w-[22ch] truncate py-2 pr-4">
                        {row.description}
                      </td>
                      <td
                        className={cn(
                          "tabular py-2 text-right font-medium whitespace-nowrap",
                          row.amountCents > 0 && "text-positive",
                        )}
                      >
                        {formatMoney(
                          row.amountCents,
                          account?.currency ?? "EUR",
                          locale,
                          { signDisplay: "always" },
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {fullResult && fullResult.errors.length > 0 && (
              <p className="text-muted-foreground flex items-start gap-2 text-xs">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                {t("previewErrors", { count: fullResult.errors.length })}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {error && (
        <p role="alert" className="text-critical text-sm">
          {error}
        </p>
      )}

      <div className="flex gap-3">
        <Button
          onClick={onImport}
          disabled={pending || !isComplete(mapping) || !accountId}
        >
          {pending
            ? tc("loading")
            : t("importCount", { count: fullResult?.rows.length ?? 0 })}
        </Button>
        <Button variant="ghost" onClick={() => setStep("pick")}>
          {tc("cancel")}
        </Button>
      </div>
    </div>
  );
}

function isComplete(mapping: Partial<ColumnMapping>): mapping is ColumnMapping {
  return (
    mapping.date !== undefined &&
    mapping.amount !== undefined &&
    mapping.description !== undefined
  );
}

function ColumnSelect({
  label,
  value,
  headers,
  onChange,
  optional,
  optionalLabel,
}: {
  label: string;
  value: number | undefined;
  headers: string[];
  onChange: (index: number | undefined) => void;
  optional?: boolean;
  optionalLabel?: string;
}) {
  const id = `col-${label.replace(/\s+/g, "-").toLowerCase()}`;
  return (
    <Field label={label} htmlFor={id}>
      <Select
        value={value ?? ""}
        onChange={(event) =>
          onChange(event.target.value === "" ? undefined : Number(event.target.value))
        }
      >
        {optional && <option value="">{optionalLabel}</option>}
        {!optional && value === undefined && <option value="">—</option>}
        {headers.map((header, index) => (
          <option key={`${header}-${index}`} value={index}>
            {header}
          </option>
        ))}
      </Select>
    </Field>
  );
}
