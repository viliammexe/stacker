import { Resend } from "resend";

import { envVar } from "@/lib/env";

/**
 * Magic-link delivery.
 *
 * Two transports, chosen by MAGIC_LINK_TRANSPORT:
 *
 *  - "console" — print the link to the server log. Lets a fresh clone sign in
 *    with no third-party account.
 *  - "resend"  — the real thing. The default.
 *
 * The flag is deliberately explicit rather than derived from NODE_ENV: an
 * OpenNext bundle reports NODE_ENV="production" even under `wrangler dev`, so
 * that check would refuse to work in local preview while still not proving
 * anything about a real deployment. MAGIC_LINK_TRANSPORT lives in `.dev.vars`,
 * which is gitignored and never uploaded, so "console" cannot reach
 * production unless someone sets that secret there on purpose.
 */

type SendMagicLinkArgs = {
  email: string;
  url: string;
  locale: "en" | "sk";
};

const SUBJECTS = {
  en: "Your Stacker sign-in link",
  sk: "Váš prihlasovací odkaz do Stackera",
} as const;

const BODY = {
  en: (url: string) => ({
    heading: "Sign in to Stacker",
    intro: "Click the button below to sign in. The link expires in 15 minutes.",
    button: "Sign in",
    fallback: `If the button does not work, paste this into your browser:\n${url}`,
    ignore: "If you did not request this email, you can safely ignore it.",
  }),
  sk: (url: string) => ({
    heading: "Prihlásenie do Stackera",
    intro: "Kliknutím na tlačidlo nižšie sa prihlásite. Odkaz platí 15 minút.",
    button: "Prihlásiť sa",
    fallback: `Ak tlačidlo nefunguje, vložte tento odkaz do prehliadača:\n${url}`,
    ignore: "Ak ste o tento e-mail nežiadali, môžete ho ignorovať.",
  }),
} as const;

function renderHtml(url: string, locale: "en" | "sk"): string {
  const t = BODY[locale](url);
  return `<!doctype html>
<html lang="${locale}">
  <body style="margin:0;padding:24px;background:#fafafa;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#171717">
    <table role="presentation" style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;padding:32px">
      <tr><td>
        <h1 style="margin:0 0 16px;font-size:20px">${t.heading}</h1>
        <p style="margin:0 0 24px;font-size:15px;line-height:1.5">${t.intro}</p>
        <a href="${url}" style="display:inline-block;background:#171717;color:#fff;text-decoration:none;padding:12px 24px;border-radius:8px;font-size:15px;font-weight:500">${t.button}</a>
        <p style="margin:24px 0 0;font-size:13px;line-height:1.5;color:#737373;word-break:break-all">${t.fallback}</p>
        <p style="margin:16px 0 0;font-size:13px;color:#737373">${t.ignore}</p>
      </td></tr>
    </table>
  </body>
</html>`;
}

export async function sendMagicLinkEmail({
  email,
  url,
  locale,
}: SendMagicLinkArgs): Promise<void> {
  const transport = envVar("MAGIC_LINK_TRANSPORT") ?? "resend";
  const apiKey = envVar("RESEND_API_KEY");
  const from = envVar("MAGIC_LINK_FROM") ?? "Stacker <noreply@example.dev>";

  if (transport === "console") {
    console.info(`\n[magic-link] transport=console — link for ${email}:\n${url}\n`);
    return;
  }

  if (!apiKey) {
    // Never fall back to logging: a magic link in a log the user cannot read
    // looks like a working sign-in while being an auth bypass for anyone who
    // can read logs.
    throw new Error(
      "RESEND_API_KEY is not set — refusing to issue a magic link that cannot be delivered. " +
        'Set the secret, or set MAGIC_LINK_TRANSPORT="console" in .dev.vars for local development.',
    );
  }

  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({
    from,
    to: email,
    subject: SUBJECTS[locale],
    html: renderHtml(url, locale),
    text: `${BODY[locale](url).intro}\n\n${url}`,
  });

  if (error) {
    throw new Error(`Failed to send magic link: ${error.message}`);
  }
}
