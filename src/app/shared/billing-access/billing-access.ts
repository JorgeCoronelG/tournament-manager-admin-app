import { HttpContext, httpResource } from "@angular/common/http";
import {
  computed,
  DestroyRef,
  effect,
  inject,
  Signal,
  untracked,
} from "@angular/core";
import { MatDialog } from "@angular/material/dialog";
import { BillingOverdue } from "../../core/http/billing-overdue";
import { SKIP_ERROR_NOTIFICATION } from "../../core/http/error.interceptor";
import { LeagueContextService } from "../../core/league-context/league-context.service";
import { CurrentUserService } from "../../core/user/current-user.service";
import { BillingAccess, LeagueBillingAccess } from "./billing-access.model";

/**
 * Only the league admin is warned and blocked by overdue payments; the
 * superadmin never is. Call it in an injection context.
 */
export function billingRestricted(): Signal<boolean> {
  const user = inject(CurrentUserService);

  return computed(() => user.can("myBilling.view"));
}

/**
 * The pending payments of the active league; nothing is asked for a superadmin
 * or while `when` is false. Call it in an injection context.
 */
export function leagueBillingAccess(when: () => boolean = () => true) {
  const league = inject(LeagueContextService);
  const restricted = billingRestricted();

  return httpResource<LeagueBillingAccess>(() => {
    const url =
      restricted() && when() ? league.leagueApi("/billing/access") : undefined;

    return url
      ? { url, context: new HttpContext().set(SKIP_ERROR_NOTIFICATION, true) }
      : undefined;
  });
}

/** Runs `reload` when a request is refused for overdue payments */
export function reloadOnBillingOverdue(reload: () => void): void {
  const overdue = inject(BillingOverdue);
  // A refusal from before this screen opened is already in what it loaded
  let seen = overdue.revision();

  effect(() => {
    const revision = overdue.revision();

    if (revision !== seen) {
      seen = revision;
      untracked(reload);
    }
  });
}

/**
 * Gate of a screen that works on a picked tournament: a suspended one is not
 * handed to the screen, so it neither shows nor asks anything of it. Call it in
 * an injection context.
 */
export function billingGate<
  T extends { id: number; billing_access?: BillingAccess },
>(
  selected: Signal<T | undefined>,
  tournaments: { reload(): boolean },
  /** False while the screen shows something else, e.g. another tab */
  panelShown: () => boolean = () => true,
) {
  const restricted = billingRestricted();
  const dialog = inject(MatDialog);
  const suspended = computed(
    () => restricted() && selected()?.billing_access?.state === "suspended",
  );

  const overdue = inject(BillingOverdue);
  const covers = (id: number | undefined) => {
    const picked = untracked(selected);

    return (
      untracked(restricted) &&
      untracked(panelShown) &&
      picked !== undefined &&
      (id === undefined || id === picked.id)
    );
  };

  inject(DestroyRef).onDestroy(overdue.register(covers));

  reloadOnBillingOverdue(() => {
    // Whatever was open belongs to the tournament the panel now replaces
    if (covers(overdue.tournamentId)) {
      dialog.closeAll();
    }

    tournaments.reload();
  });

  return {
    suspended,
    tournament: computed(() => (suspended() ? undefined : selected())),
  };
}
