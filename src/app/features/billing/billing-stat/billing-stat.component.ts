import { ChangeDetectionStrategy, Component, input } from "@angular/core";

/** A figure of the summary of a billing page; a null value is still loading */
@Component({
  selector: "app-billing-stat",
  template: `
    @if (value() === null) {
      <!-- Same height as the figure, so nothing moves when it arrives -->
      <div
        [class]="inline() ? INLINE_SKELETON : ''"
        class="animate-pulse"
        aria-hidden="true"
      >
        <div class="flex h-5 items-center">
          <div class="h-3 w-32 rounded bg-gray-500/10"></div>
        </div>
        <div class="flex h-8 items-center">
          <div class="h-6 w-24 rounded bg-gray-500/20"></div>
        </div>
      </div>
    } @else {
      <span
        [class.max-sm:text-xs]="compact()"
        class="block text-sm text-secondary"
        >{{ label() }}</span
      >
      <span
        [class.text-green-700]="saving()"
        [class.dark:text-green-400]="saving()"
        [class.max-sm:text-xl]="compact()"
        class="block break-words text-2xl font-semibold"
        >{{ value() }}</span
      >
      @if (detail(); as text) {
        <span
          [class.max-sm:text-end]="inline()"
          class="block w-full text-sm text-secondary"
          >{{ text }}</span
        >
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: "block bg-foreground rounded border-2 border-solid p-4 shadow",
    "[class.border-transparent]": "!highlighted()",
    "[class.border-primary-600]": "highlighted()",
    "[class.max-sm:!p-3]": "compact()",
    "[class.max-sm:flex]": "inline()",
    "[class.max-sm:flex-wrap]": "inline()",
    "[class.max-sm:items-center]": "inline()",
    "[class.max-sm:justify-between]": "inline()",
    "[class.max-sm:gap-x-3]": "inline()",
    "[attr.aria-busy]": "value() === null",
  },
})
export class BillingStatComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string | number | null>();
  /** A line under the figure */
  readonly detail = input<string | null>(null);
  /** Marks the figure that matters most */
  readonly highlighted = input(false);
  /** The amount is money not charged: shown in green */
  readonly saving = input(false);
  /** Phones: smaller, to share the row with another figure */
  readonly compact = input(false);
  /** Phones: the label and the figure in one row */
  readonly inline = input(false);

  readonly INLINE_SKELETON = "max-sm:flex max-sm:w-full max-sm:justify-between";
}
