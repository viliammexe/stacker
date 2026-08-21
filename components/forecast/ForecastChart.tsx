"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatDayMonth, formatDate, type CalendarDate } from "@/lib/dates";
import { formatMoney, formatMoneyCompact } from "@/lib/money";
import type { Locale } from "@/lib/i18n/config";
import type { DailyBalance, ForecastEvent } from "@/lib/forecast/types";

/**
 * Projected balance over the horizon.
 *
 * Form: one series over time, so a line with a soft area wash — not a
 * categorical palette, and no legend, because the card title already says what
 * is plotted. Adding a legend box with a single swatch would just restate it.
 *
 * The buffer is a reference line rather than a second series: it is a
 * threshold, not data, and drawing it as a series would imply two comparable
 * quantities. It carries a visible label so the meaning never rests on colour
 * alone — the same reason breach days get a text callout above the chart
 * rather than only a red tint.
 */

type Point = {
  date: CalendarDate;
  balance: number;
  events: ForecastEvent[];
  /** Mirrors `balance` but only on breach days, drawn as a second area. */
  breach: number | null;
};

export function ForecastChart({
  dailyBalances,
  bufferCents,
  currency,
  locale,
}: {
  dailyBalances: DailyBalance[];
  bufferCents: number;
  currency: string;
  locale: Locale;
}) {
  const t = useTranslations("dashboard");

  const data = useMemo<Point[]>(
    () =>
      dailyBalances.map((day) => ({
        date: day.date,
        balance: day.balanceCents,
        events: day.events,
        breach: day.balanceCents < bufferCents ? day.balanceCents : null,
      })),
    [dailyBalances, bufferCents],
  );

  const { domain, showBuffer } = useMemo(
    () => computeDomain(data.map((point) => point.balance), bufferCents),
    [data, bufferCents],
  );

  // Roughly five evenly spaced ticks, whatever the horizon length. The final
  // point is deliberately excluded: a tick sitting on the right edge gets its
  // label clipped by the chart frame ("20 Septe…").
  const ticks = useMemo(() => {
    if (data.length === 0) return [];
    const step = Math.max(Math.floor(data.length / 5), 1);
    const out: string[] = [];
    for (let i = 0; i < data.length - 2; i += step) {
      out.push(data[i]!.date);
    }
    return out;
  }, [data]);

  return (
    <div className="h-[260px] w-full sm:h-[300px]">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <defs>
            <linearGradient id="balanceWash" x1="0" y1="0" x2="0" y2="1">
              {/* ~10% wash, per the mark spec — never a saturated block. */}
              <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.16} />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.01} />
            </linearGradient>
            <linearGradient id="breachWash" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--critical)" stopOpacity={0.18} />
              <stop offset="100%" stopColor="var(--critical)" stopOpacity={0.02} />
            </linearGradient>
          </defs>

          {/* Hairline, solid, recessive — gridlines are not data. */}
          <CartesianGrid
            stroke="var(--grid)"
            strokeWidth={1}
            vertical={false}
          />

          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={{ stroke: "var(--axis)" }}
            ticks={ticks}
            tick={{ fill: "var(--faint-foreground)", fontSize: 11 }}
            tickMargin={8}
            tickFormatter={(value: string) => formatDayMonth(value, locale)}
          />
          <YAxis
            domain={domain}
            tickLine={false}
            axisLine={false}
            width={62}
            tick={{ fill: "var(--faint-foreground)", fontSize: 11 }}
            tickFormatter={(value: number) =>
              formatMoneyCompact(value, currency, locale)
            }
          />

          <Tooltip
            cursor={{ stroke: "var(--axis)", strokeWidth: 1 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const point = payload[0]?.payload as Point | undefined;
              if (!point) return null;
              return (
                <ForecastTooltip
                  point={point}
                  currency={currency}
                  locale={locale}
                  bufferCents={bufferCents}
                  belowBufferLabel={t("belowBuffer")}
                />
              );
            }}
          />

          {showBuffer && (
            <ReferenceLine
              y={bufferCents}
              stroke="var(--critical)"
              strokeDasharray="4 4"
              strokeWidth={1.5}
              label={{
                value: t("bufferLine", {
                  amount: formatMoney(bufferCents, currency, locale),
                }),
                position: "insideBottomLeft",
                fill: "var(--muted-foreground)",
                fontSize: 11,
              }}
            />
          )}

          <Area
            type="monotone"
            dataKey="balance"
            stroke="none"
            fill="url(#balanceWash)"
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="breach"
            stroke="none"
            fill="url(#breachWash)"
            connectNulls={false}
            isAnimationActive={false}
          />

          <Line
            type="monotone"
            dataKey="balance"
            stroke="var(--primary)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={false}
            activeDot={{
              r: 4.5,
              fill: "var(--primary)",
              // 2px ring in the surface colour keeps the dot legible where it
              // crosses the line or a gridline.
              stroke: "var(--card)",
              strokeWidth: 2,
            }}
            animationDuration={520}
            animationEasing="ease-out"
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Y-domain for a *level*, not a magnitude.
 *
 * Two rules that a naive `[min(...values, buffer), max(...)]` gets wrong:
 *
 *  1. **No forced zero baseline.** A balance chart answers "which way is it
 *     going and does it dip", so anchoring at zero would flatten a meaningful
 *     €2,000 swing into a hairline. (This is why a bar chart *must* start at
 *     zero and a level chart must not — bars encode magnitude by length.)
 *  2. **The buffer only joins the domain when it is relevant.** Someone with
 *     €5,000 and a €200 buffer would otherwise get a chart where 90% of the
 *     height is empty space between the two, with the actual data squashed
 *     into a band at the top. When the buffer is that far away there is no
 *     breach to warn about, so the line is dropped and the space goes to the
 *     data.
 */
function computeDomain(
  values: number[],
  bufferCents: number,
): { domain: [number, number]; showBuffer: boolean } {
  if (values.length === 0) {
    return { domain: [0, 1000], showBuffer: false };
  }

  const dataMin = Math.min(...values);
  const dataMax = Math.max(...values);
  const spread = Math.max(dataMax - dataMin, Math.abs(dataMax) * 0.05, 1000);

  // "Relevant" = within one full data spread of the series.
  const showBuffer =
    bufferCents >= dataMin - spread && bufferCents <= dataMax + spread;

  const rawMin = showBuffer ? Math.min(dataMin, bufferCents) : dataMin;
  const rawMax = showBuffer ? Math.max(dataMax, bufferCents) : dataMax;
  const pad = Math.max((rawMax - rawMin) * 0.12, 500);

  return {
    domain: [niceRound(rawMin - pad, "down"), niceRound(rawMax + pad, "up")],
    showBuffer,
  };
}

/** Round to a readable step so axis ticks land on clean numbers. */
function niceRound(value: number, direction: "up" | "down"): number {
  const magnitude = Math.abs(value);
  const step =
    magnitude >= 1_000_000 ? 100_000 : magnitude >= 100_000 ? 10_000 : 1_000;
  return direction === "up"
    ? Math.ceil(value / step) * step
    : Math.floor(value / step) * step;
}

function ForecastTooltip({
  point,
  currency,
  locale,
  bufferCents,
  belowBufferLabel,
}: {
  point: Point;
  currency: string;
  locale: Locale;
  bufferCents: number;
  belowBufferLabel: string;
}) {
  const below = point.balance < bufferCents;

  return (
    <div className="bg-popover border-border min-w-44 rounded-lg border p-3 shadow-lg">
      <p className="text-muted-foreground text-xs">
        {formatDate(point.date, locale)}
      </p>
      <p className="tabular mt-0.5 text-base font-semibold">
        {formatMoney(point.balance, currency, locale)}
      </p>

      {below && (
        <p className="text-critical mt-1 flex items-center gap-1.5 text-xs font-medium">
          <span
            aria-hidden
            className="bg-critical inline-block size-1.5 rounded-full"
          />
          {belowBufferLabel}
        </p>
      )}

      {point.events.length > 0 && (
        <ul className="border-border mt-2 space-y-1 border-t pt-2">
          {point.events.map((event, index) => (
            <li
              key={`${event.label}-${index}`}
              className="flex items-baseline justify-between gap-3 text-xs"
            >
              <span className="text-muted-foreground truncate">{event.label}</span>
              <span
                className={`tabular shrink-0 font-medium ${
                  event.amountCents > 0 ? "text-positive" : "text-foreground"
                }`}
              >
                {formatMoney(event.amountCents, currency, locale, {
                  signDisplay: "always",
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
