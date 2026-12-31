import { TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { MatIconRegistry } from "@angular/material/icon";
import { FakeMatIconRegistry } from "@angular/material/icon/testing";
import { of } from "rxjs";
import { appConfigs } from "@ui/config/app-configs";
import { provideApp } from "@ui/app.provider";
import { provideTestI18n } from "../../../../testing/i18n";
import { SnackbarService } from "../../../core/snackbar/snackbar.service";
import { sanction } from "../sanction-fixtures";
import { Sanction } from "../sanction.model";
import { SanctionsApi } from "../sanctions.api";
import { SanctionLiftDialogComponent } from "./sanction-lift-dialog.component";

describe("SanctionLiftDialogComponent", () => {
  const lift = vi.fn();
  const close = vi.fn();

  function setup(extra: Partial<Sanction> = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        provideApp({ config: appConfigs.poseidon, availableThemes: [] }),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        { provide: SanctionsApi, useValue: { lift } },
        { provide: MatDialogRef, useValue: { close } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: { tournamentId: 8, sanction: sanction(extra) },
        },
        { provide: SnackbarService, useValue: { notifyFailure: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(SanctionLiftDialogComponent);
    fixture.detectChanges();

    return fixture;
  }

  beforeEach(() => {
    lift.mockReset().mockReturnValue(of({}));
    close.mockReset();
  });

  it.each([
    [{}, "podrá jugar desde el siguiente partido."],
    [{ has_next: true }, "seguirá suspendido: tiene otra sanción"],
    [{ is_waiting: true }, "seguirá cumpliendo su sanción actual."],
    // In the middle of three: what counts is the one being served
    [
      { is_waiting: true, has_next: true },
      "seguirá cumpliendo su sanción actual.",
    ],
  ])("says what happens to the player (%o)", (extra, message) => {
    const text = (setup(extra).nativeElement as HTMLElement).textContent;

    expect(text).toContain("Luis Ramírez");
    expect(text).toContain(message);
    expect(text).toContain("La sanción se conserva en el historial.");
  });

  it("needs a reason to lift it", async () => {
    const component = setup().componentInstance;

    await component.save();
    component.liftForm.reason().value.set("   ");
    await component.save();
    expect(lift).not.toHaveBeenCalled();

    component.liftForm.reason().value.set("Se revisó el video");
    await component.save();
    expect(lift).toHaveBeenCalledWith(8, 7, "Se revisó el video");
    expect(close).toHaveBeenCalledWith(true);
  });
});
