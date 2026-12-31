import { TranslocoService } from "@jsverse/transloco";

/** "1 sanción", "2 sanciones" or nothing: what a match already has */
export function sanctionLabel(
  transloco: TranslocoService,
  count = 0,
): string | undefined {
  return count > 0
    ? transloco.translate(
        count === 1 ? "sanctions.count.one" : "sanctions.count.other",
        { count },
      )
    : undefined;
}
