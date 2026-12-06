import { computed, linkedSignal, Signal } from "@angular/core";
import { PageQuery } from "../../core/http/paginated-resource";

type Paging = Pick<PageQuery, "page" | "pageSize">;

/**
 * Pages here a list that the API returns complete. A change of `resetOn` (a
 * filter, the active league) goes back to the first page, keeping the size.
 * `listState` is the one for lists the API pages.
 */
export function localPaging<T>(items: Signal<T[]>, resetOn: Signal<unknown>) {
  const paging = linkedSignal<unknown, Paging>({
    source: resetOn,
    computation: (_, previous) => ({
      page: 0,
      pageSize: previous?.value.pageSize ?? 5,
    }),
  });

  return {
    paging: paging.asReadonly(),
    rows: computed(() => {
      const { page, pageSize } = paging();

      return items().slice(page * pageSize, (page + 1) * pageSize);
    }),
    total: computed(() => items().length),
    changePage: (event: { pageIndex: number; pageSize: number }): void =>
      paging.set({ page: event.pageIndex, pageSize: event.pageSize }),
  };
}
