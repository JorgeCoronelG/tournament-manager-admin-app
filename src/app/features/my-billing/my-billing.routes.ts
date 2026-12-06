import { Routes } from "@angular/router";

export const myBillingRoutes: Routes = [
  { path: "", pathMatch: "full", redirectTo: "proximos-cobros" },
  {
    path: "proximos-cobros",
    title: "billing.upcoming.title",
    loadComponent: () =>
      import("./my-upcoming-page/my-upcoming-page.component").then(
        (m) => m.MyUpcomingPageComponent,
      ),
  },
];
