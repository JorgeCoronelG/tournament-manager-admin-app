import { BreakpointObserver } from "@angular/cdk/layout";
import { TestBed } from "@angular/core/testing";
import { MatIconRegistry } from "@angular/material/icon";
import { FakeMatIconRegistry } from "@angular/material/icon/testing";
import { of } from "rxjs";
import { provideTestI18n } from "../../../testing/i18n";
import { FieldHelpComponent } from "./field-help.component";

describe("FieldHelpComponent", () => {
  function setup(mobile: boolean) {
    TestBed.configureTestingModule({
      providers: [
        provideTestI18n(),
        { provide: MatIconRegistry, useClass: FakeMatIconRegistry },
        {
          provide: BreakpointObserver,
          useValue: {
            observe: () => of({ matches: mobile, breakpoints: {} }),
            isMatched: () => mobile,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(FieldHelpComponent);
    fixture.componentRef.setInput("key", "tournaments.form.roundsHint");
    fixture.detectChanges();

    return fixture;
  }

  const button = (fixture: ReturnType<typeof setup>) =>
    fixture.nativeElement.querySelector("button") as HTMLButtonElement;

  afterEach(() =>
    document.querySelector(".cdk-overlay-container")?.replaceChildren(),
  );

  it("opens the explanation in a menu on phones", async () => {
    const fixture = setup(true);

    button(fixture).click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(
      document.querySelector(".mat-mdc-menu-panel")?.textContent,
    ).toContain("Cuántas veces se enfrentan");
  });

  it("keeps the click from the field around it", () => {
    for (const mobile of [true, false]) {
      TestBed.resetTestingModule();
      const fixture = setup(mobile);
      const field = vi.fn();
      fixture.nativeElement.parentElement.addEventListener("click", field);

      button(fixture).click();

      expect(field).not.toHaveBeenCalled();
    }
  });

  it("only has a tooltip on larger screens", () => {
    const fixture = setup(false);

    expect(button(fixture).getAttribute("aria-label")).toContain(
      "Cuántas veces se enfrentan",
    );
    expect(button(fixture).getAttribute("aria-haspopup")).toBeNull();
  });
});
