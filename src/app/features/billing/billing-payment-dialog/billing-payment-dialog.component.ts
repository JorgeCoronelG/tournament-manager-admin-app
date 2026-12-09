import { CurrencyPipe } from "@angular/common";
import { HttpErrorResponse } from "@angular/common/http";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from "@angular/core";
import {
  form,
  FormField,
  maxLength,
  required,
  validate,
  ValidationError,
} from "@angular/forms/signals";
import { MatButtonModule } from "@angular/material/button";
import { MatDatepickerModule } from "@angular/material/datepicker";
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { MatInputModule } from "@angular/material/input";
import { MatSelectModule } from "@angular/material/select";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { Observable, tap } from "rxjs";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { FormSubmitService } from "../../../shared/form-submit/form-submit.service";
import { injectIsMobile } from "../../../shared/responsive/is-mobile";
import { ScrollFadeComponent } from "../../../shared/scroll-fade/scroll-fade.component";
import { BillingChanges } from "../billing-changes";
import { BillingApi } from "../billing.api";
import { PaymentMethod } from "../billing.model";

export const NOTE_MAX = 500;
export const PAYMENT_METHODS: PaymentMethod[] = ["cash", "transfer", "other"];

/** A pending period to pay, with what names it */
export interface PayablePeriod {
  id: number;
  number: number;
  amount: number;
  tournamentName: string;
  leagueName: string;
}

/** The local day of a date as Y-m-d (`toISOString` would shift it to UTC) */
function localDay(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The periods the backend refused because they are no longer pending */
function invalidIds(error: unknown): number[] {
  const body: unknown =
    error instanceof HttpErrorResponse ? error.error : undefined;
  const ids = (body as { error?: { invalid_period_ids?: unknown } } | undefined)
    ?.error?.invalid_period_ids;

  return Array.isArray(ids) ? ids.filter((id) => typeof id === "number") : [];
}

/** Records one payment for one or several pending periods: all or none */
@Component({
  selector: "app-billing-payment-dialog",
  templateUrl: "./billing-payment-dialog.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    FormField,
    MatButtonModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    ScrollFadeComponent,
    TranslocoPipe,
  ],
})
export class BillingPaymentDialogComponent {
  private readonly api = inject(BillingApi);
  private readonly changes = inject(BillingChanges);
  private readonly dialogRef =
    inject<MatDialogRef<BillingPaymentDialogComponent, boolean>>(MatDialogRef);
  private readonly formSubmit = inject(FormSubmitService);
  private readonly snackbar = inject(SnackbarService);
  private readonly transloco = inject(TranslocoService);

  readonly periods = inject<PayablePeriod[]>(MAT_DIALOG_DATA);
  readonly isMobile = injectIsMobile();
  readonly methods = PAYMENT_METHODS;
  readonly noteMax = NOTE_MAX;
  readonly today = new Date();
  readonly total =
    this.periods.reduce(
      (cents, period) => cents + Math.round(period.amount * 100),
      0,
    ) / 100;

  /** Why the backend refused, and which periods */
  readonly serverError = signal<string | null>(null);
  private readonly invalid = signal<number[]>([]);
  readonly affected = computed(() =>
    this.periods.filter((period) => this.invalid().includes(period.id)),
  );

  private readonly model = signal<{
    paidOn: Date | null;
    method: PaymentMethod | "";
    note: string;
  }>({ paidOn: new Date(), method: "", note: "" });

  readonly paymentForm = form(this.model, (value) => {
    required(value.paidOn);
    required(value.method);
    validate(value.paidOn, ({ value: date }) => {
      const typed = date();

      return typed && localDay(typed) > localDay(new Date())
        ? { kind: "future" }
        : undefined;
    });
    maxLength(value.note, NOTE_MAX);
  });

  readonly noteLength = computed(() => this.model().note.length);

  errorText(errors: readonly ValidationError[]): string {
    const message = errors.find((error) => error.message)?.message;

    if (message) {
      return message;
    }

    switch (errors[0]?.kind) {
      case "future":
        return this.transloco.translate("billing.payment.future");
      case "maxLength":
        return this.transloco.translate("validation.maxLength", {
          max: NOTE_MAX,
        });
      default:
        return this.transloco.translate("validation.required");
    }
  }

  save(): Promise<boolean> {
    this.serverError.set(null);
    this.invalid.set([]);

    return this.formSubmit.submit(this.paymentForm, {
      errors: "form",
      onFormError: (message) => {
        this.serverError.set(message);
        // Something changed behind this dialog: read the screens again
        this.changes.notify();
      },
      send: () => {
        const { paidOn, method, note } = this.model();

        return this.api
          .pay({
            period_ids: this.periods.map((period) => period.id),
            // `required` already blocks an empty date or method
            paid_on: localDay(paidOn ?? new Date()),
            method: method as PaymentMethod,
            note: note.trim() || null,
          })
          .pipe(tap({ error: (e) => this.invalid.set(invalidIds(e)) }));
      },
      onSuccess: () => {
        this.changes.notifyPayment();
        this.snackbar.notifySuccess(
          this.periods.length === 1
            ? "billing.payment.saved"
            : "billing.payment.savedMany",
        );
        this.dialogRef.close(true);
      },
    });
  }
}

export function openBillingPayment(
  dialog: MatDialog,
  periods: PayablePeriod[],
): Observable<boolean | undefined> {
  return dialog
    .open<BillingPaymentDialogComponent, PayablePeriod[], boolean>(
      BillingPaymentDialogComponent,
      { data: periods, width: "520px", maxWidth: "95vw", autoFocus: "dialog" },
    )
    .afterClosed();
}
