import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import { TranslocoPipe } from "@jsverse/transloco";

/** Whether the plan can be assigned to leagues */
@Component({
  selector: "app-plan-status-chip",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  template: `<span
    [class]="classes()"
    class="inline-block rounded-full px-2 py-0.5 text-xs font-medium"
    >{{
      "plans.status." + (active() ? "active" : "inactive") | transloco
    }}</span
  >`,
})
export class PlanStatusChipComponent {
  readonly active = input.required<boolean>();

  readonly classes = computed(() =>
    this.active()
      ? "bg-green-600/10 text-green-800 dark:text-green-400"
      : "bg-gray-500/10 text-gray-600 dark:text-gray-400",
  );
}
