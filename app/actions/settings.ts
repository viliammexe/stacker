"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { getDb } from "@/lib/db/client";
import { userSettings } from "@/lib/db/schema";
import { requireUserId } from "@/lib/auth/session";
import { parseMoneyToCents } from "@/lib/money";
import type { ActionResult } from "./accounts";

const schema = z.object({
  buffer: z
    .string()
    .trim()
    .transform((value, ctx) => {
      const cents = parseMoneyToCents(value);
      if (cents === null || cents < 0) {
        ctx.addIssue({ code: "custom", message: "invalid_amount" });
        return z.NEVER;
      }
      return cents;
    }),
  // 7 to 365: below a week the chart has nothing to show; beyond a year the
  // projection is fiction.
  horizonDays: z.coerce.number().int().min(7).max(365),
});

export async function updateForecastSettings(
  formData: FormData,
): Promise<ActionResult> {
  const parsed = schema.safeParse({
    buffer: formData.get("buffer"),
    horizonDays: formData.get("horizonDays"),
  });

  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      error: issue?.message ?? "invalid",
      field: issue?.path[0]?.toString(),
    };
  }

  const userId = await requireUserId();
  const db = getDb();

  await db
    .update(userSettings)
    .set({
      bufferCents: parsed.data.buffer,
      forecastHorizonDays: parsed.data.horizonDays,
      updatedAt: new Date(),
    })
    .where(eq(userSettings.userId, userId));

  revalidatePath("/settings");
  revalidatePath("/");
  return { ok: true };
}
