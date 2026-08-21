import { getTranslations } from "next-intl/server";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * Stand-in for routes the nav links to but whose phase has not landed yet.
 * Delete each usage as the real page arrives.
 */
export async function PhasePlaceholder({
  titleKey,
  phase,
}: {
  titleKey: "transactions" | "bills" | "accounts";
  phase: string;
}) {
  const tNav = await getTranslations("nav");
  const tDash = await getTranslations("dashboard");

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{tNav(titleKey)}</h1>
      <Card>
        <CardHeader>
          <CardTitle className="text-muted-foreground text-sm font-medium">
            {tDash("comingSoon")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">{phase}</p>
        </CardContent>
      </Card>
    </div>
  );
}
