import { HttpErrorResponse } from "@angular/common/http";
import { Service, signal } from "@angular/core";

/** Whether the backend refused because of the tournament's overdue payments */
export function isBillingOverdue(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse) || error.status !== 403) {
    return false;
  }

  const body: unknown = error.error;

  return (
    (body as { error?: { code?: unknown } } | null)?.error?.code ===
    "billing_overdue"
  );
}

/** The tournament the refusal is about, when the backend says it */
function refusedTournament(error: unknown): number | undefined {
  const body: unknown =
    error instanceof HttpErrorResponse ? error.error : undefined;
  const id = (body as { error?: { tournament_id?: unknown } } | null)?.error
    ?.tournament_id;

  return typeof id === "number" ? id : undefined;
}

/** Whether a screen shows the suspension of that tournament by itself */
type Cover = (tournamentId: number | undefined) => boolean;

/** Tells the open screens that a request was refused for overdue payments */
@Service()
export class BillingOverdue {
  private readonly count = signal(0);
  readonly revision = this.count.asReadonly();

  private readonly covers = new Set<Cover>();
  private last: number | undefined;

  /** The tournament of the latest refusal */
  get tournamentId(): number | undefined {
    return this.last;
  }

  notify(error: unknown): void {
    this.last = refusedTournament(error);
    this.count.update((value) => value + 1);
  }

  /** A screen with a suspension panel; call what it returns when it goes */
  register(cover: Cover): () => void {
    this.covers.add(cover);

    return () => this.covers.delete(cover);
  }

  /** The screen already says it, so no message is needed */
  isCovered(error: unknown): boolean {
    const id = refusedTournament(error);

    return [...this.covers].some((cover) => cover(id));
  }
}
