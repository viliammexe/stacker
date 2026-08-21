import Link from "next/link";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Plus, Wallet } from "lucide-react";

import { getAccounts } from "@/lib/queries/dashboard";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatMoney } from "@/lib/money";
import type { Locale } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("accounts") };
}

export default async function AccountsPage() {
  const t = await getTranslations("accounts");
  const tNav = await getTranslations("nav");
  const locale = (await getLocale()) as Locale;
  const rows = await getAccounts();

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">{tNav("accounts")}</h1>
        <Button asChild size="sm">
          <Link href="/accounts/new">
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
              <Wallet className="size-6" />
            </span>
            <p className="mt-4 font-medium">{t("emptyTitle")}</p>
            <p className="text-muted-foreground mx-auto mt-1 max-w-xs text-sm">
              {t("emptyBody")}
            </p>
            <Button asChild className="mt-5">
              <Link href="/accounts/new">{t("add")}</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <ul className="stagger space-y-3">
          {rows.map((account) => (
            <li key={account.id}>
              <Card
                className={cn(
                  "py-4 transition-colors",
                  account.isArchived && "opacity-55",
                )}
              >
                <CardContent className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{account.name}</p>
                    <p className="text-muted-foreground text-xs">
                      {t(`kinds.${account.kind}`)}
                      {account.kind === "credit_card" && ` · ${t("excludedFromBalance")}`}
                    </p>
                  </div>
                  <p className="tabular shrink-0 font-semibold">
                    {formatMoney(account.balanceCents, account.currency, locale)}
                  </p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
