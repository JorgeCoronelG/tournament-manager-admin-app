import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";
import { whatsappUrl } from "./whatsapp";

const NAME = "Velto";

/**
 * A warning that asks to contact Velto: with a phone, the word opens the chat;
 * another kind of contact is written under the text
 */
@Component({
  selector: "app-billing-contact-text",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "block" },
  template: `
    @let link = parts();
    <p class="m-0">
      @if (link) {
        {{ link.before
        }}<a
          [href]="link.url"
          [class]="
            tone() === 'suspended'
              ? 'text-red-800 dark:text-red-300'
              : 'text-amber-800 dark:text-amber-400'
          "
          class="font-bold underline"
          rel="noopener"
          target="_blank"
          >{{ name }}</a
        >{{ link.after }}
      } @else {
        {{ text() }}
      }
    </p>
    @if (contact() && !url()) {
      <p class="m-0 mt-1">{{ contact() }}</p>
    }
  `,
})
export class BillingContactTextComponent {
  readonly text = input.required<string>();
  readonly contact = input<string | null | undefined>();

  /** The color of the warning, the one the word takes */
  readonly tone = input<"suspended" | "grace">("grace");
  /** What the chat opens with */
  readonly message = input<string>();

  readonly name = NAME;
  readonly url = computed(() => whatsappUrl(this.contact(), this.message()));
  readonly parts = computed(() => {
    const url = this.url();
    const at = this.text().indexOf(NAME);

    return url && at >= 0
      ? {
          url,
          before: this.text().slice(0, at),
          after: this.text().slice(at + NAME.length),
        }
      : null;
  });
}
