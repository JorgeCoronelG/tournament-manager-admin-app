import { Routes } from "@angular/router";

export const plansRoutes: Routes = [
  {
    path: "",
    title: "plans.title",
    loadComponent: () =>
      import("./plans-list/plans-list.component").then(
        (m) => m.PlansListComponent,
      ),
  },
];
