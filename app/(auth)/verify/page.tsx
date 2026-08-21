import Link from "next/link";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("verify");
  return { title: t("title") };
}

/**
 * Magic-link landing page.
 *
 * The happy path never renders this: the emailed link hits Better Auth's
 * verify endpoint, which sets the session cookie and redirects straight to
 * `callbackURL`. This page is the `errorCallbackURL` target — an expired or
 * already-used token lands here.
 */
export default async function VerifyPage() {
  const t = await getTranslations("verify");

  return (
    <Card>
      <CardContent className="space-y-4 text-center">
        <h1 className="font-semibold">{t("errorTitle")}</h1>
        <p className="text-muted-foreground text-sm">{t("errorBody")}</p>
        <Button asChild variant="outline" size="sm">
          <Link href="/login">{t("retry")}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
