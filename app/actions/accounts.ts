"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { scopedDb } from "@/lib/db/scoped";
import { ACCOUNT_KINDS, accounts } from "@/lib/db/schema";
import { parseMoneyToCents } from "@/lib/money";
import { ulid } from "@/lib/ids";

export type ActionResult =
  | { ok: true }
  | { ok: false; error: string; field?: string };

/**
 * Amounts arrive as whatever the user typed — "1 234,56", "1,234.56", "-40".
 * `parseMoneyToCents` is the only thing allowed to turn that into a number,
 * so the float path never touches money.
 */
const moneyField = z
  .string()
  .trim()
  .min(1)
  .transform((value, ctx) => {
    const cents = parseMoneyToCents(value);
    if (cents === null) {
      ctx.addIssue({ code: "custom", message: "invalid_amount" });
      return z.NEVER;
    }
    return cents;
  });

const accountSchema = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(ACCOUNT_KINDS),
  currency: z.string().trim().length(3).toUpperCase().default("EUR"),
  balance: moneyField,
});

export async function createAccount(formData: FormData): Promise<ActionResult> {
  const parsed = accountSchema.safeParse({
    name: formData.get("name"),
    kind: formData.get("kind"),
    currency: formData.get("currency") || "EUR",
    balance: formData.get("balance"),
  });

  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      error: issue?.message ?? "invalid",
      field: issue?.path[0]?.toString(),
    };
  }

  const { db, userId } = await scopedDb();
  await db.insert(accounts).values({
    id: ulid(),
    userId,
    name: parsed.data.name,
    kind: parsed.data.kind,
    currency: parsed.data.currency,
    balanceCents: parsed.data.balance,
    provider: "manual",
  });

  revalidatePath("/accounts");
  revalidatePath("/");
  return { ok: true };
}

export async function updateAccountBalance(
  accountId: string,
  formData: FormData,
): Promise<ActionResult> {
  const parsed = moneyField.safeParse(formData.get("balance"));
  if (!parsed.success) return { ok: false, error: "invalid_amount" };

  const { db, owned } = await scopedDb();
  // `owned()` is what stops this updating someone else's account, even though
  // the id came straight from a form field.
  await db
    .update(accounts)
    .set({ balanceCents: parsed.data })
    .where(owned(accounts, eq(accounts.id, accountId)));

  revalidatePath("/accounts");
  revalidatePath("/");
  return { ok: true };
}

export async function archiveAccount(accountId: string): Promise<ActionResult> {
  const { db, owned } = await scopedDb();
  await db
    .update(accounts)
    .set({ isArchived: true })
    .where(owned(accounts, eq(accounts.id, accountId)));

  revalidatePath("/accounts");
  revalidatePath("/");
  return { ok: true };
}
