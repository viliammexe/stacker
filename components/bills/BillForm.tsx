"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { createBill } from "@/app/actions/bills";
import { CADENCES } from "@/lib/db/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Select } from "@/components/ui/field";

export function BillForm({
  categories,
  defaultDate,
}: {
  categories: { id: string; name: string }[];
  defaultDate: string;
}) {
  const t = useTranslations("bills");
  const tc = useTranslations("common");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<{ field?: string; message: string } | null>(
    null,
  );

  function onSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await createBill(formData);
      if (!result.ok) {
        setError({
          field: result.field,
          message:
            result.error === "invalid_amount"
              ? t("invalidAmount")
              : result.error === "invalid_date"
                ? t("invalidDate")
                : tc("error"),
        });
        return;
      }
      router.push("/bills");
      router.refresh();
    });
  }

  return (
    <form action={onSubmit} className="space-y-5">
      <Field label={t("name")} htmlFor="name">
        <Input name="name" required maxLength={80} autoFocus placeholder={t("namePlaceholder")} />
      </Field>

      <Field
        label={t("amount")}
        htmlFor="amount"
        hint={t("amountHint")}
        error={error?.field === "amount" ? error.message : undefined}
      >
        <Input
          name="amount"
          required
          inputMode="decimal"
          placeholder="600,00"
          className="tabular"
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t("cadence")} htmlFor="cadence">
          <Select name="cadence" defaultValue="monthly">
            {CADENCES.map((cadence) => (
              <option key={cadence} value={cadence}>
                {t(`cadences.${cadence}`)}
              </option>
            ))}
          </Select>
        </Field>

        <Field
          label={t("nextDue")}
          htmlFor="nextDue"
          error={error?.field === "nextDue" ? error.message : undefined}
        >
          <Input name="nextDue" type="date" required defaultValue={defaultDate} />
        </Field>
      </div>

      <Field label={t("category")} htmlFor="categoryId">
        <Select name="categoryId" defaultValue="">
          <option value="">{t("noCategory")}</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
      </Field>

      <label className="flex items-center gap-2.5 text-sm">
        <input
          type="checkbox"
          name="autopay"
          className="accent-primary size-4 rounded"
        />
        {t("autopay")}
      </label>

      {error && !error.field && (
        <p role="alert" className="text-critical text-sm">
          {error.message}
        </p>
      )}

      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? tc("loading") : tc("save")}
        </Button>
        <Button type="button" variant="ghost" onClick={() => router.back()}>
          {tc("cancel")}
        </Button>
      </div>
    </form>
  );
}
