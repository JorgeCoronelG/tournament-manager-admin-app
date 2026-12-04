import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import { TranslocoPipe } from "@jsverse/transloco";
import { discountDuration } from "../discount-duration";
import { DiscountTerms } from "../discount.model";

/** "<name> · <X>% <duration>"; muted once the discount can no longer be used */
@Component({
  selector: "app-discount-chip",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  template: `<span
    [class]="classes()"
    class="inline-block max-w-full rounded-xl px-2 py-0.5 text-xs font-medium break-words"
    >{{ discount().name }} · {{ discount().percentage }}%
    {{ duration().key | transloco: duration().params }}</span
  >`,
})
export class DiscountChipComponent {
  readonly discount = input.required<DiscountTerms>();
  readonly muted = input(false);

  readonly duration = computed(() => discountDuration(this.discount()));
  readonly classes = computed(() =>
    this.muted()
      ? "bg-gray-500/10 text-gray-600 dark:text-gray-400"
      : "bg-green-600/10 text-green-800 dark:text-green-400",
  );
}
