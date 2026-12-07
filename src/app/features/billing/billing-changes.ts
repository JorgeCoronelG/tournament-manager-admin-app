import { effect, inject, Service, signal, untracked } from "@angular/core";

/**
 * Tells the billing screens that a period changed (an adjustment or a
 * payment was saved or removed), so the ones that are open read it again.
 */
@Service()
export class BillingChanges {
  private readonly count = signal(0);
  readonly revision = this.count.asReadonly();

  private readonly paid = signal(0);
  /** Payments recorded or undone: what was selected to pay no longer holds */
  readonly payments = this.paid.asReadonly();

  notify(): void {
    this.count.update((value) => value + 1);
  }

  notifyPayment(): void {
    this.paid.update((value) => value + 1);
    this.notify();
  }
}

/** Reloads `resource` whenever a period changes. Call it in an injection context. */
export function reloadOnBillingChange(resource: { reload(): boolean }): void {
  const changes = inject(BillingChanges);
  // A change from before this screen opened is already in what it loaded
  let seen = changes.revision();

  effect(() => {
    const revision = changes.revision();

    if (revision !== seen) {
      seen = revision;
      untracked(() => resource.reload());
    }
  });
}
