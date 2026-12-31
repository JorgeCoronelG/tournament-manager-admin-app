import { HttpErrorResponse } from "@angular/common/http";
import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { MatIconRegistry } from "@angular/material/icon";
import { FakeMatIconRegistry } from "@angular/material/icon/testing";
import { of, throwError } from "rxjs";
import { appConfigs } from "@ui/config/app-configs";
import { provideApp } from "@ui/app.provider";
import { provideTestI18n } from "../../../../testing/i18n";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { SanctionablePlayer, SanctionableTeam } from "../sanction.model";
import { SanctionsApi } from "../sanctions.api";
import { SanctionPlayerDialogComponent } from "./sanction-player-dialog.component";

const player = (
  id: number,
  name: string,
  jersey_number: number | null,
  suspension: SanctionablePlayer["suspension"] = null,
): SanctionablePlayer => ({
  id,
  name,
  user_code: `P${id}`,
  photo_url: null,
  jersey_number,
  suspension,
});

const team = (
  registration_id: number,
  team_name: string,
  players: SanctionablePlayer[],
  can_play = true,
): SanctionableTeam => ({
  registration_id,
  team_name,
  logo_url: null,
  can_play,
  players,
});

const halcones = team(1, "Halcones", [
  player(1, "Óscar Peña", 9),
  player(2, "Luis Ramírez", 10, "active"),
  player(3, "Iván Cordero", null, "tournament"),
]);

describe("SanctionPlayerDialogComponent", () => {
  const create = vi.fn();
  const close = vi.fn();

  function setup(
    teams = [halcones, team(2, "Real Jurica", [player(4, "Kevin Rojas", 1)])],
  ) {
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        provideApp({ config: appConfigs.poseidon, availableThemes: [] }),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        {
          provide: SanctionsApi,
          useValue: {
            create,
            players: () => ({
              hasValue: () => true,
              value: () => ({ teams }),
              isLoading: signal(false),
              error: signal(undefined),
              reload: vi.fn(),
            }),
          },
        },
        { provide: MatDialogRef, useValue: { close } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            tournamentId: 8,
            matchId: 4,
            match: "Halcones 2 - 1 Real Jurica · Jornada 4",
          },
        },
        {
          provide: SnackbarService,
          useValue: {
            failureText: (error: HttpErrorResponse) => error.error.error,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(SanctionPlayerDialogComponent);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;

    return {
      fixture,
      component: fixture.componentInstance,
      text: () => host.textContent ?? "",
      tabs: () =>
        [...host.querySelectorAll('[role="tab"]')].map((tab) =>
          tab.textContent?.trim(),
        ),
      button: (name: string) =>
        [...host.querySelectorAll("button")].find((b) =>
          b.textContent?.includes(name),
        )!,
    };
  }

  beforeEach(() => {
    create.mockReset().mockReturnValue(of({}));
    close.mockReset();
  });

  it("lists the players of the first team and changes to the other", () => {
    const { fixture, component, text, tabs } = setup();

    expect(text()).toContain("Halcones 2 - 1 Real Jurica · Jornada 4");
    expect(tabs()).toEqual(["Halcones", "Real Jurica"]);
    expect(text()).toContain("Óscar Peña");

    component.search.set("oscar");
    component.pickTeam(1);
    fixture.detectChanges();
    expect(component.search()).toBe("");
    expect(text()).toContain("Kevin Rojas");
    expect(text()).not.toContain("Óscar Peña");
  });

  it("searches by name, without accents, or jersey number", () => {
    const { component } = setup();
    const names = () => component.players().map((p) => p.name);

    component.search.set("pena");
    expect(names()).toEqual(["Óscar Peña"]);
    component.search.set("10");
    expect(names()).toEqual(["Luis Ramírez"]);
    component.search.set("zzz");
    expect(names()).toEqual([]);
  });

  it("blocks only who is suspended for the whole tournament", () => {
    const { button } = setup();

    expect(button("Iván Cordero").disabled).toBe(true);
    expect(button("Iván Cordero").textContent).toContain(
      "Suspendido todo el torneo",
    );
    expect(button("Luis Ramírez").disabled).toBe(false);
    expect(button("Luis Ramírez").textContent).toContain("Suspendido");
  });

  it("leaves out the team that no longer plays and says why", () => {
    const { fixture, tabs } = setup([
      team(2, "Real Jurica", [], false),
      halcones,
    ]);

    expect(tabs()).toEqual(["Halcones"]);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[aria-label^="Real Jurica ya no juega en este torneo"]',
      ),
    ).not.toBeNull();
  });

  it("sanctions the chosen player", async () => {
    const { fixture, component, button } = setup();

    button("Óscar Peña").click();
    fixture.detectChanges();
    component.sanctionForm.matches().value.set(3);
    component.sanctionForm.reason().value.set("Insultos");
    await component.save();

    expect(create).toHaveBeenCalledWith(8, 4, 1, {
      duration_type: "matches",
      matches: 3,
      reason: "Insultos",
    });
    expect(close).toHaveBeenCalledWith(true);
  });

  it("starts the form again with another player", () => {
    const { component } = setup();

    component.pick(halcones.players[0]);
    component.sanctionForm.reason().value.set("Insultos");
    component.change();
    expect(component.player()).toBeNull();

    component.pick(halcones.players[1]);
    expect(component.sanctionForm.reason().value()).toBe("");
    expect(component.sanctionForm.matches().value()).toBe(1);
  });

  it("tells that a suspended player waits, without an end date", () => {
    const { fixture, component, text } = setup();

    component.pick(halcones.players[1]);
    component.sanctionForm.duration_type().value.set("months");
    fixture.detectChanges();
    expect(text()).toContain(
      "Suspendido. Esta sanción empieza al cumplir las anteriores.",
    );
    expect(text()).not.toContain("Hasta el");

    component.pick(halcones.players[0]);
    component.sanctionForm.duration_type().value.set("months");
    fixture.detectChanges();
    expect(text()).toContain("Hasta el");
  });

  it("shows the backend's refusal and stays open", async () => {
    create.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { code: 422, error: "El jugador ya no está en el equipo." },
          }),
      ),
    );
    const { fixture, component, text } = setup();

    component.pick(halcones.players[0]);
    component.sanctionForm.reason().value.set("Insultos");
    await component.save();
    fixture.detectChanges();

    expect(text()).toContain("El jugador ya no está en el equipo.");
    expect(close).not.toHaveBeenCalled();
  });
});
