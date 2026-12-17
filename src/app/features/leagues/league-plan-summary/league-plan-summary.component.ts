import { CurrencyPipe } from "@angular/common";
import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TranslocoPipe } from "@jsverse/transloco";
import { DiscountChipComponent } from "../../discounts/discount-chip/discount-chip.component";
import { LeaguePlan } from "../league-plan.model";
import { ShortDatePipe } from "../../../shared/dates/short-date.pipe";

/**
 * The head of a league plan card: name, team cap, discount, monthly price and
 * the date it was agreed. An element with `cardMenu` sits next to the name on phones.
 */
@Component({
  selector: "app-league-plan-summary",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, ShortDatePipe, DiscountChipComponent, TranslocoPipe],
  host: { class: "flex flex-wrap items-start justify-between gap-x-4 gap-y-1" },
  template: `
    @let plan = leaguePlan();
    <span class="block min-w-0 max-sm:flex-1">
      <span class="block font-semibold break-words">{{ plan.plan_name }}</span>
      @let cap =
        (forOwner() ? "myPlans.upToTeams" : "leaguePlans.teamsPerTournament")
          | transloco: { count: plan.max_teams };
      @if (!sameText(plan.plan_name, cap)) {
        <span class="block text-xs text-secondary">{{ cap }}</span>
      }
      @if (forOwner() ? null : plan.discount; as discount) {
        <span class="mt-1 block">
          <app-discount-chip
            [discount]="discount"
            [muted]="plan.discount_available === false"
          />
          @if (plan.discount_available === false) {
            <span class="block text-xs text-secondary">
              {{ "leaguePlans.discountUsed" | transloco }}
            </span>
          }
        </span>
      }
    </span>
    <ng-content select="[cardMenu]" />
    <span
      class="block max-sm:order-last max-sm:w-full sm:ml-auto sm:text-right"
    >
      <span class="block">
        <span class="text-xl font-semibold max-sm:text-2xl">{{
          plan.monthly_price
            | currency
              : "MXN"
              : "symbol-narrow"
              : (plan.monthly_price % 1 ? "1.2-2" : "1.0-0")
        }}</span>
        <span class="text-xs text-secondary">
          {{ "leaguePlans.perMonth" | transloco }}
        </span>
      </span>
      @if (!forOwner()) {
        <span class="block text-xs text-secondary">
          {{
            "leaguePlans.agreedOn"
              | transloco
                : {
                    date: (plan.pactado_at ?? plan.created_at | shortDate),
                  }
          }}
        </span>
      }
    </span>
  `,
})
export class LeaguePlanSummaryComponent {
  readonly leaguePlan = input.required<LeaguePlan>();
  /** Without the date it was agreed nor the discount, told apart by "Mis planes" */
  readonly forOwner = input(false);

  /** A plan named after its teams limit does not say it twice */
  sameText(name: string, cap: string): boolean {
    return name.trim().toLowerCase() === cap.toLowerCase();
  }
}
