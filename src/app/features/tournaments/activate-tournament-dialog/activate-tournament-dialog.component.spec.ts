import { HttpErrorResponse } from "@angular/common/http";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { MatIconRegistry } from "@angular/material/icon";
import { FakeMatIconRegistry } from "@angular/material/icon/testing";
import { of, throwError } from "rxjs";
import { provideTestI18n } from "../../../../testing/i18n";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { LeagueLimitsApi } from "../../leagues/league-limits.api";
import { LeaguePlan } from "../../leagues/league-plan.model";
import { LeaguePlansApi } from "../../leagues/league-plans.api";
import { TournamentsApi } from "../tournaments.api";
import { ActivateTournamentDialogComponent } from "./activate-tournament-dialog.component";

const plan = (id: number, maxTeams = 16, available = 1): LeaguePlan => ({
  id,
  league_id: 3,
  plan_id: id,
  plan_name: `Plan ${id}`,
  max_teams: maxTeams,
  monthly_price: 399,
  quantity: 2,
  occupied: 2 - available,
  available,
  created_at: "2026-01-01T12:00:00.000Z",
  pactado_at: "2026-01-01",
});

describe("ActivateTournamentDialogComponent", () => {
  const setStatus = vi.fn();
  const close = vi.fn();
  const reload = vi.fn();

  const resource = (value: unknown) => ({
    isLoading: signal(false),
    error: signal(undefined),
    hasValue: () => true,
    value: signal(value),
    reload,
  });

  function setup(plans: LeaguePlan[], teams = 10) {
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            id: 5,
            league_id: 3,
            name: "Apertura",
            start_date: "2026-03-09",
          },
        },
        { provide: MatDialogRef, useValue: { close } },
        { provide: TournamentsApi, useValue: { setStatus } },
        {
          provide: LeaguePlansApi,
          useValue: { list: () => resource(plans) },
        },
        {
          provide: LeagueLimitsApi,
          useValue: {
            ofActiveLeague: () =>
              resource({
                usage: {
                  tournaments: [{ id: 5, active_registrations: teams }],
                },
              }),
          },
        },
        {
          provide: SnackbarService,
          useValue: { failureText: () => "Falló" },
        },
      ],
    });

    const fixture = TestBed.createComponent(ActivateTournamentDialogComponent);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;

    return {
      fixture,
      component: fixture.componentInstance,
      element,
      radios: () => Array.from(element.querySelectorAll("input")),
      confirm: () =>
        element.querySelector<HTMLButtonElement>(
          "mat-dialog-actions button[color=primary]",
        ),
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    setStatus.mockReturnValue(of({}));
  });

  it("preselects the only plan that can be chosen and says when billing starts", () => {
    const { component, element, radios, confirm } = setup([plan(1)]);

    expect(radios()[0].checked).toBe(true);
    expect(confirm()?.disabled).toBe(false);
    expect(element.textContent).toContain("10 equipos");
    expect(element.textContent).toContain("inicia el 9 mar 2026");
    expect(element.textContent).toContain("Queda 1 torneo");

    component.activate();
    expect(setStatus).toHaveBeenCalledWith(5, "in_progress", 1);
    expect(close).toHaveBeenCalledWith(true);
  });

  it("waits for a choice among several and hides the full ones", () => {
    const { fixture, radios, confirm } = setup([
      plan(1),
      plan(2),
      plan(3, 16, 0),
    ]);

    expect(radios()).toHaveLength(2);
    expect(confirm()?.disabled).toBe(true);

    radios()[1].click();
    fixture.detectChanges();
    expect(confirm()?.disabled).toBe(false);
    expect(fixture.componentInstance.selected()).toBe(2);
  });

  it("disables a plan with a cap under the tournament's teams, saying why", () => {
    const { element, radios } = setup([plan(1, 8), plan(2)]);

    expect(radios()[0].disabled).toBe(true);
    expect(radios()[1].checked).toBe(true);
    expect(element.textContent).toContain(
      "Este plan permite 8 equipos y el torneo tiene 10.",
    );
  });

  it("says what cap it needs when no plan takes the teams", () => {
    const { element, confirm } = setup([plan(1, 8)]);

    expect(element.textContent).toContain(
      "necesitas un plan de al menos 10 equipos",
    );
    expect(element.textContent).not.toContain("Se cobra desde");
    expect(confirm()?.disabled).toBe(true);
  });

  it("explains a league without plans", () => {
    const { element, confirm } = setup([]);

    expect(element.textContent).toContain(
      "Tu liga no tiene planes asignados. Contacta al administrador de Velto.",
    );
    expect(confirm()).toBeNull();
  });

  it("explains a league with every place taken", () => {
    const { element, confirm } = setup([plan(1, 16, 0)]);

    expect(element.textContent).toContain(
      "No tienes lugares disponibles. Contacta al administrador de Velto.",
    );
    expect(confirm()).toBeNull();
  });

  it("shows the backend's rejection in the dialog and reads the plans again", () => {
    setStatus.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { error: { league_plan_id: ["Sin lugares."] } },
          }),
      ),
    );
    const { component, fixture, element } = setup([plan(1)]);

    component.activate();
    fixture.detectChanges();

    expect(element.textContent).toContain("Sin lugares.");
    expect(close).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
  });

  it("shows the discount only when the tournament would get it", () => {
    const discount = {
      id: 1,
      name: "Primer torneo",
      percentage: 50,
      duration_type: "months" as const,
      duration_months: 1,
    };
    const { element } = setup([
      { ...plan(1), discount, discount_available: true },
      { ...plan(2), discount, discount_available: false },
    ]);
    const [available, used] = Array.from<HTMLElement>(
      element.querySelectorAll("label"),
    );

    expect(available.textContent).toContain(
      "Primer torneo · 50% el primer mes",
    );
    expect(available.textContent).toContain("Primer mes: $199.50");
    expect(used.querySelector("app-discount-chip")).toBeNull();
    expect(used.textContent).not.toContain("Primer mes:");
  });
});
