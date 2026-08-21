"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { updateForecastSettings } from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Select } from "@/components/ui/field";
import { centsToDecimal } from "@/lib/money";

export function ForecastSettingsForm({
  bufferCents,
  horizonDays,
  currency,
}: {
  bufferCents: number;
  horizonDays: number;
  currency: string;
}) {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function onSubmit(formData: FormData) {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await updateForecastSettings(formData);
      if (!result.ok) {
        setError(result.error === "invalid_amount" ? t("invalidAmount") : tc("error"));
        return;
      }
      setSaved(true);
      router.refresh();
      setTimeout(() => setSaved(false), 2000);
    });
  }

  return (
    <form action={onSubmit} className="space-y-5">
      <Field
        label={t("buffer")}
        htmlFor="buffer"
        hint={t("bufferHint")}
        error={error ?? undefined}
      >
        <Input
          name="buffer"
          inputMode="decimal"
          className="tabular"
          defaultValue={String(centsToDecimal(bufferCents, currency)).replace(".", ",")}
        />
      </Field>

      <Field label={t("horizon")} htmlFor="horizonDays" hint={t("horizonHint")}>
        <Select name="horizonDays" defaultValue={String(horizonDays)}>
          {[30, 60, 90].map((days) => (
            <option key={days} value={days}>
              {t("horizonDays", { days })}
            </option>
          ))}
        </Select>
      </Field>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? tc("loading") : tc("save")}
        </Button>
        {saved && (
          <span className="text-primary animate-settle text-sm font-medium">
            {t("saved")}
          </span>
        )}
      </div>
    </form>
  );
}
