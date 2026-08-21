"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { z } from "zod";

import { authClient } from "@/lib/auth/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const emailSchema = z.email();

type State =
  | { status: "idle" }
  | { status: "sending" }
  | { status: "sent"; email: string }
  | { status: "error"; message: string };

export function LoginForm() {
  const t = useTranslations("login");
  const [email, setEmail] = useState("");
  const [state, setState] = useState<State>({ status: "idle" });

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsed = emailSchema.safeParse(email.trim());
    if (!parsed.success) {
      setState({ status: "error", message: t("errorEmail") });
      return;
    }

    setState({ status: "sending" });

    const { error } = await authClient.signIn.magicLink({
      email: parsed.data,
      callbackURL: "/",
      errorCallbackURL: "/verify?error=1",
    });

    if (error) {
      setState({ status: "error", message: t("errorGeneric") });
      return;
    }
    setState({ status: "sent", email: parsed.data });
  }

  if (state.status === "sent") {
    return (
      <Card>
        <CardContent className="space-y-4 text-center">
          <h2 className="font-semibold">{t("sentTitle")}</h2>
          <p className="text-muted-foreground text-sm">
            {t("sentBody", { email: state.email })}
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setState({ status: "idle" })}
          >
            {t("sentAgain")}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const sending = state.status === "sending";

  return (
    <Card>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="email">{t("emailLabel")}</Label>
            <Input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoFocus
              required
              placeholder={t("emailPlaceholder")}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (state.status === "error") setState({ status: "idle" });
              }}
              aria-invalid={state.status === "error"}
              aria-describedby={state.status === "error" ? "email-error" : undefined}
              disabled={sending}
            />
            <p className="text-muted-foreground text-xs">{t("subtitle")}</p>
          </div>

          {state.status === "error" && (
            <p id="email-error" role="alert" className="text-destructive text-sm">
              {state.message}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={sending}>
            {sending ? t("submitting") : t("submit")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
