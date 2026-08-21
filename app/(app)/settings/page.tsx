import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";

import { requireSession } from "@/lib/auth/session";
import { getUserSettings } from "@/lib/queries/dashboard";
import { LocaleSwitcher } from "@/components/settings/LocaleSwitcher";
import { ThemeSwitcher } from "@/components/settings/ThemeSwitcher";
import { ForecastSettingsForm } from "@/components/settings/ForecastSettingsForm";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DEFAULT_THEME, THEME_COOKIE, isTheme } from "@/lib/theme";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings");
  return { title: t("title") };
}

export default async function SettingsPage() {
  const session = await requireSession();
  const t = await getTranslations("settings");
  const settings = await getUserSettings();

  const themeCookie = (await cookies()).get(THEME_COOKIE)?.value;
  const theme = isTheme(themeCookie) ? themeCookie : DEFAULT_THEME;

  const user = session.user as typeof session.user & {
    timezone?: string;
    currencyPrimary?: string;
  };
  const currency = user.currencyPrimary ?? "EUR";

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>

      <div className="stagger space-y-5">
        <Card>
          <CardHeader>
            <CardTitle>{t("forecast")}</CardTitle>
            <CardDescription>{t("forecastHint")}</CardDescription>
          </CardHeader>
          <CardContent>
            <ForecastSettingsForm
              bufferCents={settings.bufferCents}
              horizonDays={settings.forecastHorizonDays}
              currency={currency}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("appearance")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <p className="text-sm font-medium">{t("language")}</p>
              <LocaleSwitcher />
              <p className="text-muted-foreground text-xs">{t("languageHint")}</p>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">{t("theme")}</p>
              <ThemeSwitcher current={theme} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("profile")}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-muted-foreground text-xs">{t("email")}</dt>
                <dd className="mt-0.5 truncate">{user.email}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">{t("timezone")}</dt>
                <dd className="mt-0.5">{user.timezone ?? "Europe/Bratislava"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">{t("currency")}</dt>
                <dd className="mt-0.5">{currency}</dd>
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
    </div>
  );
}
