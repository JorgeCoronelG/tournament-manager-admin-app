import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA } from "@angular/material/dialog";
import { provideTestI18n } from "../../../../testing/i18n";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { BillingApi } from "../billing.api";
import { TournamentBillingDialogComponent } from "./tournament-billing-dialog.component";

describe("TournamentBillingDialogComponent", () => {
  function setup(value: unknown, error?: Error) {
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        { provide: MAT_DIALOG_DATA, useValue: { tournament: { id: 7 } } },
        {
          provide: BillingApi,
          useValue: {
            tournament: () => ({
              isLoading: signal(false),
              error: signal(error),
              hasValue: () => !error,
              value: signal(value),
            }),
          },
        },
        {
          provide: SnackbarService,
          useValue: { failureText: () => "Sin plan" },
        },
      ],
    });
    TestBed.overrideComponent(TournamentBillingDialogComponent, {
      set: { template: "" },
    });

    return TestBed.createComponent(TournamentBillingDialogComponent)
      .componentInstance;
  }

  it("lists the periods with the plan of the tournament", () => {
    const component = setup({
      plan_name: "Hasta 16 equipos",
      discount: {
        name: "Primer torneo",
        percentage: 50,
        duration_type: "months",
        duration_months: 1,
      },
      periods: [{ number: 1 }],
    });

    expect(component.periods()).toEqual([
      { number: 1, plan_name: "Hasta 16 equipos" },
    ]);
    expect(component.duration()?.key).toBe("discounts.duration.firstMonth");
    expect(component.errorText()).toBe("");
  });

  it("shows what the backend answered when it cannot be billed", () => {
    expect(setup(undefined, new Error("422")).errorText()).toBe("Sin plan");
  });
});
