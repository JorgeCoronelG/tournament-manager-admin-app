import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { MatIconModule } from "@angular/material/icon";
import { TranslocoPipe } from "@jsverse/transloco";
import { billingDate } from "../../billing/billing-dates";
import { discountDuration } from "../../discounts/discount-duration";
import { LeaguePlanSummaryComponent } from "../../leagues/league-plan-summary/league-plan-summary.component";
import { LeaguePlanUsageComponent } from "../../leagues/league-plan-usage/league-plan-usage.component";
import { LeaguePlan } from "../../leagues/league-plan.model";

/** A plan of the league: its slots, its discount and when it was assigned */
@Component({
  selector: "app-my-plan-card",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LeaguePlanSummaryComponent,
    LeaguePlanUsageComponent,
    MatIconModule,
    TranslocoPipe,
  ],
  host: { class: "flex flex-col gap-3 rounded bg-foreground p-4 shadow" },
  template: `
    @let plan = leaguePlan();
    <app-league-plan-summary [forOwner]="true" [leaguePlan]="plan" />
    <app-league-plan-usage [leaguePlan]="plan" [full]="true" />
    <div class="border-0 border-t border-solid border-divider pt-3 text-sm">
      @if (plan.discount; as discount) {
        <span
          [class]="
            plan.discount_available === false
              ? 'bg-gray-500/10 text-gray-600 dark:text-gray-400'
              : 'bg-green-600/10 text-green-800 dark:text-green-400'
          "
          class="inline-flex max-w-full items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-medium"
        >
          <mat-icon
            class="shrink-0 !size-4 !text-base"
            svgIcon="mat:discount"
          />
          @let text = duration(discount);
          {{ discount.percentage }}% {{ text.key | transloco: text.params }}
        </span>
        <span class="mt-2 block break-words text-secondary">
          {{ discount.name }} ·
          {{
            "myPlans.discountApplied"
              | transloco
                : { used: plan.discount_uses ?? 0, quantity: plan.quantity }
          }}
        </span>
      } @else {
        <span class="text-secondary">{{
          "myPlans.noDiscount" | transloco
        }}</span>
      }
    </div>
    <span class="mt-auto flex items-center gap-1.5 text-xs text-secondary">
      <mat-icon
        class="shrink-0 !size-4 !text-base"
        svgIcon="mat:calendar_today"
      />
      {{
        "myPlans.assignedOn"
          | transloco
            : { date: date(plan.pactado_at ?? plan.created_at.slice(0, 10)) }
      }}
    </span>
  `,
})
export class MyPlanCardComponent {
  readonly leaguePlan = input.required<LeaguePlan>();
  readonly duration = discountDuration;
  readonly date = billingDate;
}
