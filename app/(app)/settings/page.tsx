import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { requireSession } from "@/lib/auth/session";
import { LocaleSwitcher } from "@/components/settings/LocaleSwitcher";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings");
  return { title: t("title") };
}

export default async function SettingsPage() {
  const session = await requireSession();
  const t = await getTranslations("settings");

  // Better Auth surfaces the additional user fields we declared in
  // lib/auth/config.ts, but types them loosely — narrow them here.
  const user = session.user as typeof session.user & {
    timezone?: string;
    currencyPrimary?: string;
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>

      <Card>
        <CardHeader>
          <CardTitle>{t("language")}</CardTitle>
          <CardDescription>{t("languageHint")}</CardDescription>
        </CardHeader>
        <CardContent>
          <LocaleSwitcher />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("profile")}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">{t("email")}</dt>
              <dd>{user.email}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("timezone")}</dt>
              <dd>{user.timezone ?? "Europe/Bratislava"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("currency")}</dt>
              <dd>{user.currencyPrimary ?? "EUR"}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("install")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="text-muted-foreground space-y-2 text-sm">
            <li>{t("installIos")}</li>
            <li>{t("installAndroid")}</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
