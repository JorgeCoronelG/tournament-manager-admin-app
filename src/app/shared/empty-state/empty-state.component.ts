import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { MatIconModule } from "@angular/material/icon";

/** An empty list or page: icon, what is missing, why, and optionally a way forward */
@Component({
  selector: "app-empty-state",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  host: {
    class:
      "flex flex-col items-center rounded bg-foreground px-6 py-12 text-center shadow",
  },
  template: `
    <span
      class="mb-6 flex size-14 items-center justify-center rounded-full bg-primary-600/10"
    >
      <mat-icon
        class="text-primary-600 dark:text-primary-400"
        [svgIcon]="icon()"
      />
    </span>
    <h3 class="m-0 mb-2 text-lg font-semibold">{{ title() }}</h3>
    <p class="m-0 max-w-md text-secondary">{{ message() }}</p>
    <div class="mt-6 empty:hidden"><ng-content /></div>
  `,
})
export class EmptyStateComponent {
  readonly icon = input.required<string>();
  readonly title = input.required<string>();
  readonly message = input.required<string>();
}
