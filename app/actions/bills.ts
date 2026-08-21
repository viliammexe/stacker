"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { scopedDb } from "@/lib/db/scoped";
import { CADENCES, billPayments, bills } from "@/lib/db/schema";
import { addMonths, isCalendarDate, today } from "@/lib/dates";
import { parseMoneyToCents } from "@/lib/money";
import { ulid } from "@/lib/ids";
import type { ActionResult } from "./accounts";

const moneyField = z
  .string()
  .trim()
  .min(1)
  .transform((value, ctx) => {
    const cents = parseMoneyToCents(value);
    if (cents === null || cents === 0) {
      ctx.addIssue({ code: "custom", message: "invalid_amount" });
      return z.NEVER;
    }
    // Bills are stored positive; the forecast applies the sign.
    return Math.abs(cents);
  });

const billSchema = z.object({
  name: z.string().trim().min(1).max(80),
  payee: z.string().trim().max(80).optional(),
  amount: moneyField,
  currency: z.string().trim().length(3).toUpperCase().default("EUR"),
  cadence: z.enum(CADENCES),
  nextDue: z.string().refine(isCalendarDate, { message: "invalid_date" }),
  categoryId: z.string().trim().min(1).optional(),
  autopay: z.coerce.boolean().default(false),
});

export async function createBill(formData: FormData): Promise<ActionResult> {
  const parsed = billSchema.safeParse({
    name: formData.get("name"),
    payee: formData.get("payee") || undefined,
    amount: formData.get("amount"),
    currency: formData.get("currency") || "EUR",
    cadence: formData.get("cadence"),
    nextDue: formData.get("nextDue"),
    categoryId: formData.get("categoryId") || undefined,
    autopay: formData.get("autopay") === "on",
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
  await db.insert(bills).values({
    id: ulid(),
    userId,
    name: parsed.data.name,
    payee: parsed.data.payee ?? null,
    amountCents: parsed.data.amount,
    currency: parsed.data.currency,
    cadence: parsed.data.cadence,
    nextDue: parsed.data.nextDue,
    categoryId: parsed.data.categoryId ?? null,
    autopay: parsed.data.autopay,
    status: "active",
  });

  revalidatePath("/bills");
  revalidatePath("/");
  return { ok: true };
}

/**
 * Record a bill as paid and roll it to its next occurrence.
 *
 * The roll uses `addMonths` on the *existing* due date rather than counting
 * from today, so a bill paid three days late stays on its own schedule instead
 * of drifting later every month.
 */
export async function markBillPaid(
  billId: string,
  timezone: string,
): Promise<ActionResult> {
  const { db, userId, owned } = await scopedDb();

  const rows = await db
    .select()
    .from(bills)
    .where(owned(bills, eq(bills.id, billId)))
    .limit(1);

  const bill = rows[0];
  if (!bill) return { ok: false, error: "not_found" };

  const paidOn = today(timezone);
  const stepMonths =
    bill.cadence === "monthly"
      ? 1
      : bill.cadence === "quarterly"
        ? 3
        : bill.cadence === "yearly"
          ? 12
          : 0;

  await db.batch([
    db.insert(billPayments).values({
      id: ulid(),
      userId,
      billId: bill.id,
      paidOn,
      amountCents: bill.amountCents,
    }),
    stepMonths === 0
      ? // A one-off bill is done once paid, not rescheduled.
        db
          .update(bills)
          .set({ status: "archived" })
          .where(owned(bills, eq(bills.id, billId)))
      : db
          .update(bills)
          .set({ nextDue: addMonths(bill.nextDue, stepMonths) })
          .where(owned(bills, eq(bills.id, billId))),
  ]);

  revalidatePath("/bills");
  revalidatePath("/");
  return { ok: true };
}

export async function setBillStatus(
  billId: string,
  status: "active" | "paused" | "archived",
): Promise<ActionResult> {
  const { db, owned } = await scopedDb();
  await db
    .update(bills)
    .set({ status })
    .where(owned(bills, eq(bills.id, billId)));

  revalidatePath("/bills");
  revalidatePath("/");
  return { ok: true };
}
