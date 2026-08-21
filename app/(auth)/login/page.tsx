import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { LoginForm } from "@/components/auth/LoginForm";
import { LocaleSwitcher } from "@/components/settings/LocaleSwitcher";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("login");
  return { title: t("title") };
}

export default async function LoginPage() {
  const t = await getTranslations();

  return (
    <div className="space-y-8">
      <header className="space-y-2 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">{t("app.name")}</h1>
        <p className="text-muted-foreground text-sm">{t("app.tagline")}</p>
      </header>

      <LoginForm />

      <div className="flex justify-center">
        <LocaleSwitcher variant="compact" />
      </div>
    </div>
  );
}
