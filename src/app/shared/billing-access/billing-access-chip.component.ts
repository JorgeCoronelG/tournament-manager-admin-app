import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import { MatIconModule } from "@angular/material/icon";
import { MatTooltipModule } from "@angular/material/tooltip";
import { TranslocoPipe } from "@jsverse/transloco";
import { billingRestricted } from "./billing-access";
import { BillingAccess } from "./billing-access.model";

/** "Pago pendiente" or "Suspendido" next to a tournament; nothing when it is ok */
@Component({
  selector: "app-billing-access-chip",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, MatTooltipModule, TranslocoPipe],
  template: `
    @if (state(); as state) {
      <span
        [class]="
          state === 'suspended'
            ? 'bg-red-600/10 text-red-800 dark:text-red-400'
            : 'bg-amber-500/10 text-amber-800 dark:text-amber-400'
        "
        class="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium leading-normal"
      >
        @if (!textOnly()) {
          <mat-icon
            class="!m-0 shrink-0 !size-3.5 !text-sm"
            [svgIcon]="state === 'suspended' ? 'mat:lock' : 'mat:warning'"
          />
        }
        {{ "billingAccess.chip." + state | transloco }}
        @if (state === "suspended" && reason()) {
          <!-- A tap opens it too: phones have no hover -->
          <button
            #tip="matTooltip"
            (click)="tip.show()"
            [attr.aria-label]="reason()"
            [matTooltip]="reason()"
            class="-m-1 flex cursor-pointer rounded-full border-0 bg-transparent p-1 text-inherit"
            matTooltipClass="app-tooltip-titled"
            matTooltipTouchGestures="off"
            type="button"
          >
            <mat-icon
              class="!m-0 shrink-0 !size-3.5 !text-sm"
              svgIcon="mat:info"
            />
          </button>
        }
      </span>
    }
  `,
})
export class BillingAccessChipComponent {
  readonly access = input<BillingAccess | undefined>();
  /** A list label, shown to the superadmin too */
  readonly informative = input(false);

  /** Without the icon: the options of a select */
  readonly textOnly = input(false);
  /** Tooltip of "Suspendido": its first line reads as the title */
  readonly reason = input("");

  private readonly restricted = billingRestricted();

  readonly state = computed(() => {
    const state = this.access()?.state;

    return state && state !== "ok" && (this.informative() || this.restricted())
      ? state
      : null;
  });
}
