import { DiscountDuration } from "./discount.model";

/**
 * The text of a discount's duration ("el primer mes", "los primeros 3 meses",
 * "todo el torneo") as a translation key and its params: the only place that
 * decides it. A `column` text stands on its own ("Primer mes"); the default one
 * goes inside a sentence.
 */
export function discountDuration(
  { duration_type, duration_months }: DiscountDuration,
  style: "duration" | "durationColumn" = "duration",
): { key: string; params: { count: number } } {
  const count = duration_months ?? 0;
  const key =
    duration_type === "whole_tournament"
      ? "whole"
      : count === 1
        ? "firstMonth"
        : "firstMonths";

  return { key: `discounts.${style}.${key}`, params: { count } };
}
