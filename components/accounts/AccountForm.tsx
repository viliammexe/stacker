"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { createAccount } from "@/app/actions/accounts";
import { ACCOUNT_KINDS } from "@/lib/db/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Select } from "@/components/ui/field";

export function AccountForm() {
  const t = useTranslations("accounts");
  const tc = useTranslations("common");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<{ field?: string; message: string } | null>(
    null,
  );

  function onSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await createAccount(formData);
      if (!result.ok) {
        setError({
          field: result.field,
          message:
            result.error === "invalid_amount" ? t("invalidAmount") : tc("error"),
        });
        return;
      }
      router.push("/accounts");
      router.refresh();
    });
  }

  return (
    <form action={onSubmit} className="space-y-5">
      <Field label={t("name")} htmlFor="name">
        <Input name="name" required maxLength={80} autoFocus placeholder={t("namePlaceholder")} />
      </Field>

      <Field label={t("kind")} htmlFor="kind">
        <Select name="kind" defaultValue="checking">
          {ACCOUNT_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {t(`kinds.${kind}`)}
            </option>
          ))}
        </Select>
      </Field>

      <Field
        label={t("balance")}
        htmlFor="balance"
        hint={t("balanceHint")}
        error={error?.field === "balance" ? error.message : undefined}
      >
        <Input
          name="balance"
          required
          inputMode="decimal"
          placeholder="1 234,56"
          className="tabular"
        />
      </Field>

      <Field label={t("currency")} htmlFor="currency">
        <Select name="currency" defaultValue="EUR">
          {["EUR", "USD", "CZK", "GBP", "PLN"].map((code) => (
            <option key={code} value={code}>
              {code}
            </option>
          ))}
        </Select>
      </Field>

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
