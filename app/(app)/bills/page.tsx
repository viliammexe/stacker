import Link from "next/link";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Plus, Receipt } from "lucide-react";

import { requireSession } from "@/lib/auth/session";
import { getBills } from "@/lib/queries/dashboard";
import { BillRow } from "@/components/bills/BillRow";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { today } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/config";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("bills") };
}

export default async function BillsPage() {
  const session = await requireSession();
  const t = await getTranslations("bills");
  const tNav = await getTranslations("nav");
  const locale = (await getLocale()) as Locale;
  const rows = await getBills();

  const user = session.user as typeof session.user & { timezone?: string };
  const timezone = user.timezone ?? "Europe/Bratislava";
  const todayDate = today(timezone);

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">{tNav("bills")}</h1>
        <Button asChild size="sm">
          <Link href="/bills/new">
            <Plus aria-hidden />
            {t("add")}
          </Link>
        </Button>
      </header>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <span
              aria-hidden
              className="bg-accent-wash text-primary mx-auto flex size-12 items-center justify-center rounded-xl"
            >
              <Receipt className="size-6" />
            </span>
            <p className="mt-4 font-medium">{t("emptyTitle")}</p>
            <p className="text-muted-foreground mx-auto mt-1 max-w-xs text-sm">
              {t("emptyBody")}
            </p>
            <Button asChild className="mt-5">
              <Link href="/bills/new">{t("add")}</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <ul className="stagger space-y-3">
          {rows.map((bill) => (
            <li key={bill.id}>
              <BillRow
                bill={{
                  id: bill.id,
                  name: bill.name,
                  amountCents: bill.amountCents,
                  currency: bill.currency,
                  cadence: bill.cadence,
                  nextDue: bill.nextDue,
                  status: bill.status,
                  autopay: bill.autopay,
                }}
                today={todayDate}
                timezone={timezone}
                locale={locale}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
