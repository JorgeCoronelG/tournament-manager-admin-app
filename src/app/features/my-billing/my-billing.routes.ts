import { Routes } from "@angular/router";

export const myBillingRoutes: Routes = [
  { path: "", pathMatch: "full", redirectTo: "gestion" },
  {
    path: "gestion",
    title: "billing.title",
    data: { ofLeague: true },
    loadComponent: () =>
      import("../billing/billing-page/billing-page.component").then(
        (m) => m.BillingPageComponent,
      ),
  },
  {
    path: "proximos-cobros",
    title: "billing.upcoming.title",
    loadComponent: () =>
      import("./my-upcoming-page/my-upcoming-page.component").then(
        (m) => m.MyUpcomingPageComponent,
      ),
  },
];
