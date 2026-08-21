import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AccountForm } from "@/components/accounts/AccountForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("accounts");
  return { title: t("add") };
}

export default async function NewAccountPage() {
  const t = await getTranslations("accounts");

  return (
    <div className="animate-rise mx-auto max-w-md space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">{t("add")}</h1>
        <p className="text-muted-foreground mt-1 text-sm">{t("addHint")}</p>
      </header>
      <AccountForm />
    </div>
  );
}
