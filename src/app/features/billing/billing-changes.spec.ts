import { TestBed } from "@angular/core/testing";
import { BillingChanges, reloadOnBillingChange } from "./billing-changes";

describe("reloadOnBillingChange", () => {
  function setup() {
    const reload = vi.fn(() => true);
    const changes = TestBed.inject(BillingChanges);
    TestBed.runInInjectionContext(() => reloadOnBillingChange({ reload }));
    TestBed.tick();

    return { reload, changes };
  }

  it("does not reload on its own", () => {
    expect(setup().reload).not.toHaveBeenCalled();
  });

  it("reloads each time a period changes", () => {
    const { reload, changes } = setup();

    changes.notify();
    TestBed.tick();
    changes.notify();
    TestBed.tick();

    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("ignores a change from before it opened", () => {
    TestBed.inject(BillingChanges).notify();

    expect(setup().reload).not.toHaveBeenCalled();
  });
});
