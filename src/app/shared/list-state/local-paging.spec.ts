import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { localPaging } from "./local-paging";

describe("localPaging", () => {
  const items = signal([1, 2, 3, 4, 5, 6, 7]);
  const key = signal(1);
  const create = () =>
    TestBed.runInInjectionContext(() => localPaging(items, key));

  beforeEach(() => key.set(1));

  it("starts with five rows and pages the full list", () => {
    const list = create();
    expect(list.total()).toBe(7);
    expect(list.rows()).toEqual([1, 2, 3, 4, 5]);

    list.changePage({ pageIndex: 1, pageSize: 5 });
    expect(list.rows()).toEqual([6, 7]);

    list.changePage({ pageIndex: 0, pageSize: 10 });
    expect(list.rows()).toHaveLength(7);
  });

  it("goes back to the first page on reset, keeping the size", () => {
    const list = create();
    list.changePage({ pageIndex: 1, pageSize: 10 });
    expect(list.paging().page).toBe(1);

    key.set(2);

    expect(list.paging()).toEqual({ page: 0, pageSize: 10 });
  });
});
