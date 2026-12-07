import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA, MatDialog } from "@angular/material/dialog";
import { provideTestI18n } from "../../../../testing/i18n";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { BillingApi } from "../billing.api";
import { TournamentBillingDialogComponent } from "./tournament-billing-dialog.component";

describe("TournamentBillingDialogComponent", () => {
  const open = vi.fn();

  beforeEach(() => {
    open.mockClear();
    // MatDialogModule, imported by the component, brings its own MatDialog
    vi.spyOn(MatDialog.prototype, "open").mockImplementation(open);
  });

  afterEach(() => vi.restoreAllMocks());

  function setup(value: unknown, error?: Error) {
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        {
          provide: MAT_DIALOG_DATA,
          useValue: { tournament: { id: 7 }, league: { name: "Liga 01" } },
        },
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

  it("keeps an adjusted period's own discount, without the duration of the tournament", () => {
    const component = setup({
      plan_name: "Hasta 16 equipos",
      discount: {
        name: "Primer torneo",
        percentage: 50,
        duration_type: "months",
        duration_months: 1,
      },
      periods: [
        {
          number: 1,
          discount: { name: "Ajuste manual", percentage: 25 },
          adjustment: { reason: "Cortesía" },
        },
      ],
    });

    expect(component.periods()[0].discount).toEqual({
      name: "Ajuste manual",
      percentage: 25,
    });
  });

  it("opens the adjustment of a saved period with its tournament and league", () => {
    const component = setup({ plan_name: "x", discount: null, periods: [] });

    component.adjustPeriod({ id: 31, number: 1 } as never);

    expect(open).toHaveBeenCalledOnce();
    expect(open.mock.calls[0][1].data).toMatchObject({
      tournament: { id: 7 },
      leagueName: "Liga 01",
      period: { id: 31, adjustment: null },
    });
  });

  it("does not open it for a period that is not saved", () => {
    setup({ plan_name: "x", discount: null, periods: [] }).adjustPeriod({
      number: 2,
    } as never);

    expect(open).not.toHaveBeenCalled();
  });

  it("shows what the backend answered when it cannot be billed", () => {
    expect(setup(undefined, new Error("422")).errorText()).toBe("Sin plan");
  });
});
