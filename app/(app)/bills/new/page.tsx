import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { requireSession } from "@/lib/auth/session";
import { BillForm } from "@/components/bills/BillForm";
import { getCategoriesForLocale } from "@/lib/queries/categories";
import { today } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/config";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("bills");
  return { title: t("add") };
}

export default async function NewBillPage() {
  const session = await requireSession();
  const t = await getTranslations("bills");
  const locale = (await getLocale()) as Locale;
  const categories = await getCategoriesForLocale(locale);

  const user = session.user as typeof session.user & { timezone?: string };

  return (
    <div className="animate-rise mx-auto max-w-md space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">{t("add")}</h1>
        <p className="text-muted-foreground mt-1 text-sm">{t("addHint")}</p>
      </header>
      <BillForm
        categories={categories.filter((c) => c.kind === "expense")}
        defaultDate={today(user.timezone ?? "Europe/Bratislava")}
      />
    </div>
  );
}
