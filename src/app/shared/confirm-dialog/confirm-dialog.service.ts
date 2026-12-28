import { inject, Service } from "@angular/core";
import { MatDialog } from "@angular/material/dialog";
import { TranslocoService } from "@jsverse/transloco";
import { map, Observable } from "rxjs";
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
  ConfirmSummary,
} from "./confirm-dialog.component";

export interface ConfirmOptions {
  /**
   * Translation key prefix: `<key>.title`, `<key>.message` and `<key>.confirm`
   * (e.g. `leagues.delete`) are the dialog's title, text and confirm button
   */
  key: string;
  /** Values for the message, e.g. `{ name: "Ana Pérez" }` */
  params?: Record<string, unknown>;
  /** Confirm button color: `danger` (red, default) or `primary` */
  tone?: "danger" | "primary";
  /** Cancel button with an outline instead of plain text */
  cancelOutlined?: boolean;
  /** Fixed width (e.g. `440px`); by default it fits its text, up to 480px */
  width?: string;
  /** What the action is about, shown before the message (already translated) */
  summary?: ConfirmSummary;
  /** Translation key of a warning shown under the message */
  warningKey?: string;
}

/** A long message wraps instead of stretching the dialog; phones keep 16px margins */
const DEFAULT_MAX_WIDTH = "min(480px, calc(100vw - 32px))";

/** The message is shown as HTML (so a text can bold a value): values are escaped */
export const escapeHtml = (value: unknown): unknown =>
  typeof value === "string"
    ? value
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
    : value;

/** Asks the user to confirm a destructive action */
@Service()
export class ConfirmDialogService {
  private readonly dialog = inject(MatDialog);
  private readonly transloco = inject(TranslocoService);

  /** Emits once: `true` if the user confirmed, `false` if they cancelled or dismissed it */
  confirm({
    key,
    params,
    tone,
    cancelOutlined,
    width,
    warningKey,
    summary,
  }: ConfirmOptions): Observable<boolean> {
    return this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(
        ConfirmDialogComponent,
        {
          // Focus the dialog itself, not its first button: nothing looks selected,
          // and the focus trap and Escape still work
          autoFocus: "dialog",
          ...(width
            ? { width, maxWidth: "95vw" }
            : { maxWidth: DEFAULT_MAX_WIDTH }),
          data: {
            tone,
            cancelOutlined,
            ...(summary ? { summary } : {}),
            ...(warningKey
              ? { warning: this.transloco.translate(warningKey) }
              : {}),
            title: this.transloco.translate(`${key}.title`),
            message: this.transloco.translate(
              `${key}.message`,
              params &&
                Object.fromEntries(
                  Object.entries(params).map(([k, v]) => [k, escapeHtml(v)]),
                ),
            ),
            confirmLabel: this.transloco.translate(`${key}.confirm`),
          },
        },
      )
      .afterClosed()
      .pipe(map((confirmed) => confirmed === true));
  }
}
