import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { BreakpointObserver } from "@angular/cdk/layout";
import { MatDialog } from "@angular/material/dialog";
import { MatIconRegistry } from "@angular/material/icon";
import { FakeMatIconRegistry } from "@angular/material/icon/testing";
import { provideRouter } from "@angular/router";
import { of } from "rxjs";
import { appConfigs } from "@ui/config/app-configs";
import { provideApp } from "@ui/app.provider";
import { provideTestI18n } from "../../../../testing/i18n";
import { LeagueContextService } from "../../../core/league-context/league-context.service";
import { MyLeague } from "../../../core/league-context/my-league.model";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { CurrentUserService } from "../../../core/user/current-user.service";
import { RegistrationsApi } from "../../registrations/registrations.api";
import { Tournament } from "../../tournaments/tournament.model";
import { TournamentsApi } from "../../tournaments/tournaments.api";
import { SanctionEditDialogComponent } from "../sanction-edit-dialog/sanction-edit-dialog.component";
import { sanction } from "../sanction-fixtures";
import { SanctionLiftDialogComponent } from "../sanction-lift-dialog/sanction-lift-dialog.component";
import { Sanction } from "../sanction.model";
import { SanctionsApi } from "../sanctions.api";
import { SanctionsPageComponent } from "./sanctions-page.component";

describe("SanctionsPageComponent", () => {
  const reload = vi.fn();
  const open = vi.fn();
  const notifySuccess = vi.fn();
  const options = vi.fn();

  function setup({
    mobile = false,
    status = "in_progress",
    rows = [sanction()],
  }: {
    mobile?: boolean;
    status?: Tournament["status"];
    rows?: Sanction[];
  } = {}) {
    const league = { id: 1, name: "Liga" } as MyLeague;
    options.mockReturnValue({
      hasValue: () => true,
      value: () => ({
        data: [
          { id: 1, name: "T1", status },
          { id: 2, name: "T2", status },
        ],
      }),
    });
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        {
          provide: BreakpointObserver,
          useValue: {
            observe: (q: string) =>
              of({ matches: mobile && q.includes("599"), breakpoints: {} }),
            isMatched: (q: string) => mobile && q.includes("599"),
          },
        },
        provideRouter([]),
        provideApp({ config: appConfigs.poseidon, availableThemes: [] }),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        { provide: TournamentsApi, useValue: { options } },
        {
          provide: RegistrationsApi,
          useValue: {
            all: () => ({
              hasValue: () => true,
              value: () => ({ data: [{ id: 5, team: { name: "Halcones" } }] }),
            }),
          },
        },
        {
          provide: SanctionsApi,
          useValue: {
            list: () => ({
              resource: {
                isLoading: signal(false),
                error: signal(undefined),
                reload,
                hasValue: () => true,
                value: () => ({}),
              },
              rows: signal(rows),
              total: signal(rows.length),
            }),
          },
        },
        {
          provide: LeagueContextService,
          useValue: {
            activeLeague: signal(league),
            activeLeagueId: () => 1,
            leagues: signal([league]),
            isLoading: signal(false),
            error: signal(undefined),
            reload: vi.fn(),
          },
        },
        { provide: MatDialog, useValue: { open } },
        { provide: SnackbarService, useValue: { notifySuccess } },
      ],
    });
    TestBed.inject(CurrentUserService).setUser({
      id: 1,
      name: "Ada",
      role: "",
      roles: ["league_admin"],
      avatarUrl: null,
    });

    const fixture = TestBed.createComponent(SanctionsPageComponent);
    fixture.componentInstance.picker.set({ tournament: 1 });
    fixture.detectChanges();

    return fixture;
  }

  const text = (fixture: { nativeElement: HTMLElement }) =>
    (fixture.nativeElement.textContent ?? "").replace(/\s+/g, " ");

  beforeEach(() => {
    reload.mockReset();
    notifySuccess.mockReset();
    open.mockReset().mockReturnValue({ afterClosed: () => of(true) });
  });

  it("offers the tournaments that started, the finished ones too", () => {
    setup();

    expect(options).toHaveBeenCalledWith([
      "in_progress",
      "playoffs",
      "finished",
    ]);
  });

  it("shows the player, the origin, the reason with its match and the progress", () => {
    const content = text(setup());

    expect(content).toContain("Halcones · Dorsal 9");
    expect(content).toContain("Decisión de la liga");
    expect(content).toContain("Jornada 4 · vs Real Jurica");
    expect(content).toContain("4 partidos");
    expect(content).toContain("Cumplió 2 de 4");
  });

  it("writes every kind of suspension", () => {
    const page = setup().componentInstance;
    const texts = (extra: Partial<Sanction>) => [
      page.durationText(sanction(extra)),
      page.progressText(sanction(extra)),
    ];

    expect(texts({ matches: 1, matches_served: 0 })).toEqual([
      "1 partido",
      "Cumplió 0 de 1",
    ]);
    expect(
      texts({ duration_type: "months", months: 2, ends_on: "2027-02-13" }),
    ).toEqual(["2 meses", "Hasta el 13 feb 2027"]);
    expect(
      texts({ duration_type: "months", months: 1, ends_on: "2027-01-13" })[0],
    ).toBe("1 mes");
    expect(texts({ duration_type: "tournament" })).toEqual([
      "Todo el torneo",
      "Hasta que termine",
    ]);
    expect(texts({ is_waiting: true })[1]).toBe(
      "Empieza al cumplir la anterior",
    );
  });

  it("puts the menu first on phones and the actions last on desktop", () => {
    expect(setup({ mobile: true }).componentInstance.columns()).toEqual([
      "actionsMenu",
      "player",
      "origin",
      "reason",
      "duration",
    ]);

    TestBed.resetTestingModule();
    expect(setup().componentInstance.columns()).toEqual([
      "player",
      "origin",
      "reason",
      "duration",
      "actions",
    ]);
  });

  it("has the status instead of actions in the history", () => {
    const fixture = setup({
      rows: [
        sanction({
          status: "lifted",
          lift_reason: "Se revisó el video",
          closed_at: "2026-09-15T18:00:00.000Z",
        }),
      ],
    });
    fixture.componentInstance.selectedTab.set(1);
    fixture.detectChanges();

    expect(fixture.componentInstance.columns().at(-1)).toBe("status");
    expect(text(fixture)).toContain("Quitada");
    expect(text(fixture)).toContain("Se revisó el video · 15 sep 2026");
    expect(text(fixture)).not.toContain("Cumplió 2 de 4");
  });

  it("only looks at a finished tournament", () => {
    const page = setup({ status: "finished" }).componentInstance;

    expect(page.columns()).toEqual(["player", "origin", "reason", "duration"]);
    page.edit(sanction());
    expect(open).not.toHaveBeenCalled();
  });

  it("tells apart no sanctions, no history and no results", () => {
    const fixture = setup({ rows: [] });
    expect(text(fixture)).toContain("No hay sanciones activas en este torneo.");

    fixture.componentInstance.selectedTab.set(1);
    fixture.detectChanges();
    expect(text(fixture)).toContain(
      "Todavía no hay sanciones en el historial de este torneo.",
    );

    fixture.componentInstance.filtersForm.origin().value.set("league");
    fixture.detectChanges();
    expect(fixture.componentInstance.hasFilters()).toBe(true);
    expect(text(fixture)).not.toContain("Todavía no hay sanciones");
  });

  it("clears the filters when the tournament changes", () => {
    const page = setup().componentInstance;

    page.filtersForm.team().value.set(5);
    expect(page.activeFilters()).toBe(1);
    page.picker.set({ tournament: 2 });

    expect(page.filters()).toEqual({ search: "", team: "", origin: "" });
  });

  it("edits and lifts from the row, then reloads and tells", () => {
    const page = setup().componentInstance;
    const [edit, lift] = page.rowActions(sanction());

    edit.run();
    expect(open).toHaveBeenLastCalledWith(
      SanctionEditDialogComponent,
      expect.objectContaining({
        data: { tournamentId: 1, sanction: sanction() },
      }),
    );
    expect(notifySuccess).toHaveBeenLastCalledWith("sanctions.saved");

    lift.run();
    expect(lift.danger).toBe(true);
    expect(open).toHaveBeenLastCalledWith(
      SanctionLiftDialogComponent,
      expect.anything(),
    );
    expect(notifySuccess).toHaveBeenLastCalledWith("sanctions.lifted");
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("does not reload when the dialog is cancelled", () => {
    open.mockReturnValue({ afterClosed: () => of(undefined) });
    setup().componentInstance.edit(sanction());

    expect(reload).not.toHaveBeenCalled();
    expect(notifySuccess).not.toHaveBeenCalled();
  });
});
