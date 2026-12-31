import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from "@angular/core";
import { MatBadgeModule } from "@angular/material/badge";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { MatTooltipModule } from "@angular/material/tooltip";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { sanctionLabel } from "../sanction-label";

/** The gavel of a played match, with how many sanctions it already has */
@Component({
  selector: "app-sanction-button",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "inline-flex" },
  imports: [
    MatBadgeModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    TranslocoPipe,
  ],
  template: `
    <button
      (click)="pressed.emit()"
      [attr.aria-label]="label()"
      [class]="
        compact()
          ? 'size-9! p-1.5! [&_.mat-mdc-button-touch-target]:hidden'
          : ''
      "
      [matBadge]="count()"
      [matBadgeHidden]="!count()"
      [matTooltip]="'sanctions.action' | transloco"
      class="app-action-primary"
      mat-icon-button
      type="button"
    >
      <mat-icon svgIcon="mat:gavel" />
    </button>
  `,
})
export class SanctionButtonComponent {
  private readonly transloco = inject(TranslocoService);

  readonly count = input(0);
  /** The size of the bracket's buttons */
  readonly compact = input(false);
  readonly pressed = output<void>();

  protected readonly label = computed(() =>
    [
      this.transloco.translate("sanctions.action"),
      sanctionLabel(this.transloco, this.count()),
    ]
      .filter(Boolean)
      .join(", "),
  );
}
