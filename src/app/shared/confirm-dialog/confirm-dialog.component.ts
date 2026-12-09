import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MAT_DIALOG_DATA, MatDialogModule } from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import { TranslocoPipe } from "@jsverse/transloco";

/** What the action is about, in a box before the message */
export interface ConfirmSummary {
  title: string;
  subtitle: string;
  rows: Array<{ label: string; value: string }>;
}

export interface ConfirmDialogData {
  summary?: ConfirmSummary;
  title: string;
  message: string;
  confirmLabel: string;
  /** `danger` (default, red) for destructive actions; `primary` for the rest */
  tone?: "danger" | "primary";
  /** Cancel button with an outline instead of plain text */
  cancelOutlined?: boolean;
  /** A consequence to notice, in an amber box under the message */
  warning?: string;
}

/** Closes with `true` when confirmed, `undefined` otherwise */
@Component({
  selector: "app-confirm-dialog",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatDialogModule, MatIconModule, TranslocoPipe],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    @if (data.summary; as summary) {
      <div class="px-6 pt-2">
        <div class="rounded bg-hover p-3 text-sm">
          <p class="m-0 break-words font-semibold">{{ summary.title }}</p>
          <p class="m-0 break-words text-secondary">{{ summary.subtitle }}</p>
          <dl class="m-0 mt-2">
            @for (row of summary.rows; track row.label) {
              <div class="flex justify-between gap-3">
                <dt class="text-secondary">{{ row.label }}</dt>
                <dd class="m-0 font-semibold">{{ row.value }}</dd>
              </div>
            }
          </dl>
        </div>
      </div>
    }
    <mat-dialog-content
      [innerHTML]="data.message"
      class="whitespace-pre-line break-words [&_small]:mt-2 [&_small]:block [&_small]:text-sm [&_small]:text-secondary [&_mark]:whitespace-nowrap [&_mark]:bg-transparent [&_mark]:font-normal [&_mark]:text-green-700 dark:[&_mark]:text-green-400"
    />
    @if (data.warning) {
      <div class="px-6 pb-2 pt-4">
        <p
          class="m-0 flex items-center gap-3 rounded bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-400"
        >
          <mat-icon class="shrink-0 !size-5 !text-xl" svgIcon="mat:warning" />
          <span>{{ data.warning }}</span>
        </p>
      </div>
    }
    <mat-dialog-actions align="end">
      @if (data.cancelOutlined) {
        <button
          class="max-sm:!h-auto max-sm:!min-h-11 max-sm:!min-w-0 max-sm:!flex-1 max-sm:!whitespace-normal max-sm:!px-2 max-sm:py-2"
          mat-stroked-button
          mat-dialog-close
          type="button"
        >
          {{ "common.cancel" | transloco }}
        </button>
      } @else {
        <button
          class="max-sm:!h-auto max-sm:!min-h-11 max-sm:!min-w-0 max-sm:!flex-1 max-sm:!whitespace-normal max-sm:!px-2 max-sm:py-2"
          mat-button
          mat-dialog-close
          type="button"
        >
          {{ "common.cancel" | transloco }}
        </button>
      }
      <button
        class="max-sm:!h-auto max-sm:!min-h-11 max-sm:!min-w-0 max-sm:!flex-1 max-sm:!whitespace-normal max-sm:!px-2 max-sm:py-2"
        [color]="data.tone === 'primary' ? undefined : 'warn'"
        [mat-dialog-close]="true"
        mat-flat-button
        type="button"
      >
        {{ data.confirmLabel }}
      </button>
    </mat-dialog-actions>
  `,
})
export class ConfirmDialogComponent {
  protected readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
}
