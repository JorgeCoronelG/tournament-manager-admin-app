import {
  maxLength,
  required,
  SchemaPathTree,
  validate,
} from "@angular/forms/signals";
import {
  MAX_SANCTION_AMOUNT,
  MAX_SANCTION_REASON,
  SanctionBody,
  SanctionDuration,
} from "./sanction.model";

/** What is asked to sanction a player and to edit a sanction */
export interface SanctionFormModel {
  duration_type: SanctionDuration;
  matches: number | null;
  months: number | null;
  reason: string;
}

export const newSanctionModel = (): SanctionFormModel => ({
  duration_type: "matches",
  matches: 1,
  months: 1,
  reason: "",
});

/** `served`: matches already served, the least a sanction by matches can have */
export function sanctionRules(
  path: SchemaPathTree<SanctionFormModel>,
  served = 0,
): void {
  for (const type of ["matches", "months"] as const) {
    validate(path[type], ({ value, valueOf }) => {
      // Only the field on screen counts
      if (valueOf(path.duration_type) !== type) {
        return undefined;
      }

      const amount = value();

      if (type === "matches" && served > 0 && (amount ?? 0) < served) {
        return { kind: "served" };
      }

      if (amount === null || !Number.isInteger(amount) || amount < 1) {
        return { kind: "positiveInteger" };
      }

      return amount > MAX_SANCTION_AMOUNT ? { kind: "amountMax" } : undefined;
    });
  }

  required(path.reason);
  validate(path.reason, ({ value }) =>
    value() && !value().trim() ? { kind: "required" } : undefined,
  );
  maxLength(path.reason, MAX_SANCTION_REASON);
}

/** Only the amount of the chosen duration is sent */
export function sanctionBody({
  duration_type,
  matches,
  months,
  reason,
}: SanctionFormModel): SanctionBody {
  return {
    duration_type,
    ...(duration_type === "matches" ? { matches: matches as number } : {}),
    ...(duration_type === "months" ? { months: months as number } : {}),
    reason: reason.trim(),
  };
}
