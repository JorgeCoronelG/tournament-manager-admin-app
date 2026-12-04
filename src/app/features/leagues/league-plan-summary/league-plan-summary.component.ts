import { CurrencyPipe, DatePipe } from "@angular/common";
import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TranslocoPipe } from "@jsverse/transloco";
import { DiscountChipComponent } from "../../discounts/discount-chip/discount-chip.component";
import { LeaguePlan } from "../league-plan.model";

/**
 * The head of a league plan card: name, team cap, discount, monthly price and
 * the date it was agreed. An element with `cardMenu` sits next to the name on phones.
 */
@Component({
  selector: "app-league-plan-summary",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, DiscountChipComponent, TranslocoPipe],
  host: { class: "flex flex-wrap items-start justify-between gap-x-4 gap-y-1" },
  template: `
    @let plan = leaguePlan();
    <span class="block min-w-0 max-sm:flex-1">
      <span class="block font-semibold break-words">{{ plan.plan_name }}</span>
      <span class="block text-xs text-secondary">
        {{
          "leaguePlans.teamsPerTournament"
            | transloco: { count: plan.max_teams }
        }}
      </span>
      @if (plan.discount; as discount) {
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
      <span class="block text-xs text-secondary">
        {{
          "leaguePlans.agreedOn"
            | transloco
              : {
                  date:
                    (plan.pactado_at ?? plan.created_at | date: "dd/MM/yyyy"),
                }
        }}
      </span>
    </span>
  `,
})
export class LeaguePlanSummaryComponent {
  readonly leaguePlan = input.required<LeaguePlan>();
}
