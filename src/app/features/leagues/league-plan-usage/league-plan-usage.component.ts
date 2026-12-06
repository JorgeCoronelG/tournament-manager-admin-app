import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { TranslocoPipe } from "@jsverse/transloco";
import { LeaguePlan } from "../league-plan.model";

/** How many tournaments of a league plan are in use and how many are left */
@Component({
  selector: "app-league-plan-usage",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatProgressBarModule, TranslocoPipe],
  host: { class: "block" },
  template: `
    @let plan = leaguePlan();
    @let counts = { occupied: plan.occupied, quantity: plan.quantity };
    <div class="mb-1 flex flex-wrap justify-between gap-x-2 text-sm">
      @if (full()) {
        <span>{{ "leaguePlans.inUse" | transloco: counts }}</span>
      } @else {
        <span class="max-sm:hidden">{{
          "leaguePlans.inUse" | transloco: counts
        }}</span>
        <span class="sm:hidden">{{
          "leaguePlans.inUseShort" | transloco: counts
        }}</span>
      }
      <span class="font-medium text-primary-600 dark:text-primary-400">
        {{
          (plan.available === 1
            ? "leaguePlans.availableOne"
            : "leaguePlans.availableMany"
          ) | transloco: { count: plan.available }
        }}
      </span>
    </div>
    <mat-progress-bar
      [attr.aria-label]="plan.plan_name"
      [value]="(plan.occupied / plan.quantity) * 100"
      class="rounded-full dark:[--mat-progress-bar-track-color:theme(colors.gray.500)]"
      mode="determinate"
    />
  `,
})
export class LeaguePlanUsageComponent {
  readonly leaguePlan = input.required<LeaguePlan>();
  /** The full text at every size, not the short one on phones */
  readonly full = input(false);
}
