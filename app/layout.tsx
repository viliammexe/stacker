import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Manrope } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";

import { DEFAULT_THEME, THEME_COOKIE, isTheme, themeClass } from "@/lib/theme";

import "./globals.css";

/**
 * One typeface, every weight — including the hero figure. A display or serif
 * face on a money number reads as decoration rather than data.
 *
 * `latin-ext` is not optional: it carries ľ ť ž č š ĺ ŕ ď ň, without which
 * every Slovak string falls back mid-word to a different font.
 */
const manrope = Manrope({
  subsets: ["latin", "latin-ext"],
  variable: "--font-manrope",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("app");
  return {
    title: {
      default: t("name"),
      template: `%s · ${t("name")}`,
    },
    description: t("tagline"),
    applicationName: t("name"),
    manifest: "/manifest.webmanifest",
    icons: {
      // iOS ignores the manifest icons when adding to the home screen.
      apple: "/icons/apple-touch-icon.png",
    },
    appleWebApp: {
      capable: true,
      title: t("name"),
      statusBarStyle: "default",
    },
    formatDetection: {
      // Stops iOS turning amounts and reference numbers into phone links.
      telephone: false,
    },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f4ef" },
    { media: "(prefers-color-scheme: dark)", color: "#100f0d" },
  ],
  width: "device-width",
  initialScale: 1,
  // Installed PWAs should not rubber-band zoom on double tap, but pinch zoom
  // stays available — capping it would be an accessibility regression.
  maximumScale: 5,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  const messages = await getMessages();

  // Resolved on the server so the first paint is already the right theme.
  const themeCookie = (await cookies()).get(THEME_COOKIE)?.value;
  const theme = isTheme(themeCookie) ? themeCookie : DEFAULT_THEME;

  return (
    <html
      lang={locale}
      className={`${manrope.variable} ${themeClass(theme)}`}
      suppressHydrationWarning
    >
      <body className="paper min-h-dvh">
        <NextIntlClientProvider locale={locale} messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
