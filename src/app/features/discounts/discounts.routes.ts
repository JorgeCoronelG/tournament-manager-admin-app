import { Routes } from "@angular/router";

export const discountsRoutes: Routes = [
  {
    path: "",
    title: "discounts.title",
    loadComponent: () =>
      import("./discounts-list/discounts-list.component").then(
        (m) => m.DiscountsListComponent,
      ),
  },
];
