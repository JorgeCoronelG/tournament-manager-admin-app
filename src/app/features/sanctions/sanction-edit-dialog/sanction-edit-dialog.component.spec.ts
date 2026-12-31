import { HttpErrorResponse } from "@angular/common/http";
import { TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { MatIconRegistry } from "@angular/material/icon";
import { FakeMatIconRegistry } from "@angular/material/icon/testing";
import { of, throwError } from "rxjs";
import { appConfigs } from "@ui/config/app-configs";
import { provideApp } from "@ui/app.provider";
import { provideTestI18n } from "../../../../testing/i18n";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { sanction } from "../sanction-fixtures";
import { Sanction } from "../sanction.model";
import { SanctionsApi } from "../sanctions.api";
import { SanctionEditDialogComponent } from "./sanction-edit-dialog.component";

describe("SanctionEditDialogComponent", () => {
  const update = vi.fn();
  const close = vi.fn();

  function setup(extra: Partial<Sanction> = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        provideApp({ config: appConfigs.poseidon, availableThemes: [] }),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        { provide: SanctionsApi, useValue: { update } },
        { provide: MatDialogRef, useValue: { close } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: { tournamentId: 8, sanction: sanction(extra) },
        },
        {
          provide: SnackbarService,
          useValue: {
            failureText: (error: HttpErrorResponse) => error.error.error,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(SanctionEditDialogComponent);
    fixture.detectChanges();

    return {
      fixture,
      component: fixture.componentInstance,
      form: fixture.componentInstance.sanctionForm,
      text: () => (fixture.nativeElement as HTMLElement).textContent ?? "",
    };
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 4, 9, 12) });
    update.mockReset().mockReturnValue(of({}));
    close.mockReset();
  });

  afterEach(() => vi.useRealTimers());

  it("shows the player, team, origin and match", () => {
    const { text } = setup();

    expect(text()).toContain("Luis Ramírez");
    expect(text()).toContain("Halcones · Decisión de la liga · Jornada 4");
  });

  it("does not go below the matches already served", async () => {
    const { fixture, component, form, text } = setup();

    form.matches().value.set(1);
    await component.save();
    fixture.detectChanges();

    expect(update).not.toHaveBeenCalled();
    expect(text()).toContain("Debe ser 2 o más: ya cumplió 2 partidos");

    form.matches().value.set(2);
    expect(form().valid()).toBe(true);
  });

  it("asks for a positive whole number when nothing was served", () => {
    const { form } = setup({ matches_served: 0 });

    for (const bad of [0, -1, 1.5, null]) {
      form.matches().value.set(bad);
      expect(form.matches().errors()[0]?.kind).toBe("positiveInteger");
    }
    form.matches().value.set(100);
    expect(form.matches().errors()[0]?.kind).toBe("amountMax");
  });

  it("sends only the amount of the chosen duration", async () => {
    const { component, form } = setup();

    // An invalid amount that is not on screen does not block saving
    form.matches().value.set(null);
    form.duration_type().value.set("months");
    form.months().value.set(2);
    form.reason().value.set("  Amenazas ");
    await component.save();

    expect(update).toHaveBeenCalledWith(8, 7, {
      duration_type: "months",
      months: 2,
      reason: "Amenazas",
    });
    expect(close).toHaveBeenCalledWith(true);

    form.duration_type().value.set("tournament");
    await component.save();
    expect(update).toHaveBeenLastCalledWith(8, 7, {
      duration_type: "tournament",
      reason: "Amenazas",
    });
  });

  it("counts the months from today, or from its start if it was by months", () => {
    const changed = setup();
    changed.form.duration_type().value.set("months");
    changed.fixture.detectChanges();
    expect(changed.text()).toContain("Hasta el 9 jun 2026");

    TestBed.resetTestingModule();
    const same = setup({
      duration_type: "months",
      matches: null,
      months: 2,
      starts_on: "2026-04-20",
    });
    expect(same.text()).toContain("Hasta el 20 jun 2026");
  });

  it("shows no end date while it waits for another sanction", () => {
    const { text } = setup({
      duration_type: "months",
      matches: null,
      months: 2,
      starts_on: null,
      is_waiting: true,
    });

    expect(text()).not.toContain("Hasta el");
  });

  it("requires a reason that is not only spaces", async () => {
    const { component, form } = setup();

    form.reason().value.set("   ");
    await component.save();

    expect(form.reason().invalid()).toBe(true);
    expect(update).not.toHaveBeenCalled();
  });

  it("shows the backend's refusal in the dialog and stays open", async () => {
    update.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { code: 422, error: "La sanción ya terminó." },
          }),
      ),
    );
    const { fixture, component, form, text } = setup();

    form.matches().value.set(5);
    await component.save();
    fixture.detectChanges();

    expect(text()).toContain("La sanción ya terminó.");
    expect(close).not.toHaveBeenCalled();
  });
});
