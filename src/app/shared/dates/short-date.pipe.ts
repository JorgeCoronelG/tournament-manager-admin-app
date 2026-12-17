import { Pipe, PipeTransform } from "@angular/core";
import {
  billingDate,
  billingDateTime,
} from "../../features/billing/billing-dates";

/**
 * The short date of Facturación for the whole panel: "3 dic 2026", or
 * "3 dic 2026, 8:48 am" with `"time"`. Takes a `Y-m-d` date (read as written),
 * a timestamp (read in the browser's time) or a `Date`.
 */
@Pipe({ name: "shortDate" })
export class ShortDatePipe implements PipeTransform {
  transform(
    value: string | Date | null | undefined,
    withTime?: "time",
  ): string {
    if (!value) {
      return "";
    }

    if (withTime) {
      return billingDateTime(
        value instanceof Date ? value.toISOString() : value,
      );
    }

    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return billingDate(value);
    }

    const date = value instanceof Date ? value : new Date(value);
    const pad = (part: number) => String(part).padStart(2, "0");

    return billingDate(
      `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    );
  }
}
