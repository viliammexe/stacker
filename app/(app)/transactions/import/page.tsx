import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { getAccounts } from "@/lib/queries/dashboard";
import { CsvImporter } from "@/components/transactions/CsvImporter";
import type { Locale } from "@/lib/i18n/config";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("import");
  return { title: t("title") };
}

export default async function ImportPage() {
  const t = await getTranslations("import");
  const locale = (await getLocale()) as Locale;
  const accounts = await getAccounts();

  // Nothing to import into — send them to create an account first.
  if (accounts.length === 0) redirect("/accounts/new");

  return (
    <div className="animate-rise mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground mt-1 text-sm">{t("subtitle")}</p>
      </header>

      <CsvImporter
        accounts={accounts
          .filter((a) => !a.isArchived)
          .map((a) => ({ id: a.id, name: a.name, currency: a.currency }))}
        locale={locale}
      />
    </div>
  );
}
