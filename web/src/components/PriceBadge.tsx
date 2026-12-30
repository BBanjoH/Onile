import { PRICE_VERDICT_LABELS, type PriceVerdict } from "@/lib/constants";
import type { ListingPriceSignal } from "@/lib/valuation";

const VERDICT_STYLES: Record<PriceVerdict, string> = {
  BELOW_MARKET: "bg-sky-50 text-sky-700",
  FAIR: "bg-brand-50 text-brand-700",
  SLIGHTLY_ABOVE: "bg-amber-50 text-amber-700",
  ABOVE_MARKET: "bg-orange-100 text-orange-800",
  HEAVILY_INFLATED: "bg-red-100 text-red-800",
  UNKNOWN: "bg-gray-100 text-gray-600",
};

/**
 * The price signal as it appears on a listing card.
 *
 * Renders nothing below moderate confidence. A badge is read as a verdict
 * however it is captioned, so showing one off two thin data points would do
 * the same thing we object to in asking-price "valuations" — attach
 * certainty to a guess. Thin data gets the full panel's hedged wording on
 * the property page instead, not a badge here.
 */
export default function PriceBadge({
  signal,
  className = "",
}: {
  signal: ListingPriceSignal | null;
  className?: string;
}) {
  if (!signal || signal.verdict === "UNKNOWN") return null;
  if (signal.confidence !== "HIGH" && signal.confidence !== "MEDIUM") return null;

  const gap = signal.gapPercent;
  const caption =
    gap === null
      ? PRICE_VERDICT_LABELS[signal.verdict]
      : gap > 0
        ? `${gap}% above market`
        : gap < 0
          ? `${Math.abs(gap)}% below market`
          : "At market rate";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ${VERDICT_STYLES[signal.verdict]} ${className}`}
      title={`Compared with ${signal.sampleSize} report${signal.sampleSize === 1 ? "" : "s"} of what tenants actually paid nearby`}
    >
      {caption}
    </span>
  );
}
