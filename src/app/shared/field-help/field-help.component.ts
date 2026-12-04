import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { MatMenuModule } from "@angular/material/menu";
import { MatTooltipModule } from "@angular/material/tooltip";
import { TranslocoService } from "@jsverse/transloco";
import { switchMap } from "rxjs";
import { injectIsMobile } from "../responsive/is-mobile";

/**
 * The info button that explains a field (use it with `matSuffix`). A tooltip,
 * except on phones: they have none, so a touch opens the text in a menu.
 */
@Component({
  selector: "app-field-help",
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The click must not reach the form field: it would open a `mat-select`
  host: { class: "inline-flex", "(click)": "$event.stopPropagation()" },
  imports: [MatButtonModule, MatIconModule, MatMenuModule, MatTooltipModule],
  template: `
    @if (isMobile()) {
      <button
        [attr.aria-label]="text()"
        [matMenuTriggerFor]="menu"
        class="text-secondary [&_.mat-mdc-button-touch-target]:hidden"
        matIconButton
        type="button"
      >
        <mat-icon svgIcon="mat:info" />
      </button>
      <mat-menu #menu="matMenu" xPosition="before">
        <p class="m-0 px-4 py-2 text-sm">{{ text() }}</p>
      </mat-menu>
    } @else {
      <button
        [attr.aria-label]="text()"
        [matTooltip]="text() ?? ''"
        class="text-secondary [&_.mat-mdc-button-touch-target]:hidden"
        matIconButton
        type="button"
      >
        <mat-icon svgIcon="mat:info" />
      </button>
    }
  `,
})
export class FieldHelpComponent {
  private readonly transloco = inject(TranslocoService);

  /** Translation key of the explanation */
  readonly key = input.required<string>();
  /** Values the explanation needs */
  readonly params = input<Record<string, unknown>>();

  protected readonly isMobile = injectIsMobile();

  private readonly lang = toSignal(
    this.transloco.langChanges$.pipe(
      switchMap((lang) => this.transloco.selectTranslation(lang)),
    ),
  );
  protected readonly text = computed(() => {
    this.lang();

    return this.transloco.translate<string>(this.key(), this.params());
  });
}
