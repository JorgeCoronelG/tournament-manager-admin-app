import { TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { of } from "rxjs";
import { provideTestI18n } from "../../../testing/i18n";
import { ConfirmDialogComponent } from "./confirm-dialog.component";
import { ConfirmDialogService } from "./confirm-dialog.service";

describe("ConfirmDialogService", () => {
  const open = vi.fn();

  beforeEach(() => {
    open.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        { provide: MatDialog, useValue: { open } },
      ],
    });
  });

  function confirm(result: boolean | undefined) {
    open.mockReturnValue({ afterClosed: () => of(result) });
    const emitted: boolean[] = [];

    TestBed.inject(ConfirmDialogService)
      .confirm({ key: "leagues.delete", params: { name: "Liga Norte" } })
      .subscribe((value) => emitted.push(value));

    return emitted;
  }

  it("opens the dialog with the translated texts and a default maximum width", () => {
    confirm(true);

    expect(open).toHaveBeenCalledWith(ConfirmDialogComponent, {
      autoFocus: "dialog",
      maxWidth: "min(480px, calc(100vw - 32px))",
      data: {
        title: "¿Eliminar liga?",
        message:
          "¿Seguro que quieres eliminar la liga <b>Liga Norte</b>?\n\nEsta acción no se puede deshacer.",
        confirmLabel: "Eliminar",
      },
    });
  });

  it("takes a fixed width and a warning under the message", () => {
    open.mockReturnValue({ afterClosed: () => of(true) });

    TestBed.inject(ConfirmDialogService)
      .confirm({
        key: "leagues.delete",
        width: "480px",
        warningKey: "billing.adjustment.zeroWarning",
      })
      .subscribe();

    expect(open).toHaveBeenCalledWith(
      ConfirmDialogComponent,
      expect.objectContaining({
        width: "480px",
        maxWidth: "95vw",
        data: expect.objectContaining({
          warning: "El periodo quedará en $0.00 y no generará cobro.",
        }),
      }),
    );
  });

  it("emits true only when the user confirms", () => {
    expect(confirm(true)).toEqual([true]);
    expect(confirm(undefined)).toEqual([false]);
    expect(confirm(false)).toEqual([false]);
  });
});
