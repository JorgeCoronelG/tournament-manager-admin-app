import { LayoutComponent } from "./layouts/layout/layout.component";
import { AppRoutes } from "@ui/interfaces/app-route.interface";
import { fieldsRoutes } from "./features/fields/fields.routes";
import { leaguesRoutes } from "./features/leagues/leagues.routes";
import { myBillingRoutes } from "./features/my-billing/my-billing.routes";
import { myPlansRoutes } from "./features/my-plans/my-plans.routes";
import { billingRoutes } from "./features/billing/billing.routes";
import { discountsRoutes } from "./features/discounts/discounts.routes";
import { plansRoutes } from "./features/plans/plans.routes";
import { playersRoutes } from "./features/players/players.routes";
import { refereesRoutes } from "./features/referees/referees.routes";
import { teamsRoutes } from "./features/teams/teams.routes";
import { tournamentsRoutes } from "./features/tournaments/tournaments.routes";
import { usersRoutes } from "./features/users/users.routes";
import { environment } from "../environments/environment";
import { authGuard } from "./core/auth/auth.guard";
import { capabilityGuard } from "./core/auth/capability.guard";
import { guestGuard } from "./core/auth/guest.guard";

export const appRoutes: AppRoutes = [
  {
    path: "",
    pathMatch: "full",
    title: "login.title",
    canActivate: [guestGuard],
    loadComponent: () =>
      import("./features/login/login.component").then((m) => m.LoginComponent),
  },
  {
    path: "recuperar-contrasena",
    title: "forgotPassword.title",
    canActivate: [guestGuard],
    loadComponent: () =>
      import("./features/forgot-password/forgot-password.component").then(
        (m) => m.ForgotPasswordComponent,
      ),
  },
  {
    path: "activar-cuenta",
    title: "activateAccount.title",
    canActivate: [guestGuard],
    loadComponent: () =>
      import("./features/activate-account/activate-account.component").then(
        (m) => m.ActivateAccountComponent,
      ),
  },
  {
    path: "dashboard",
    component: LayoutComponent,
    canActivate: [authGuard],
    children: [
      {
        path: "",
        pathMatch: "full",
        title: "dashboard.title",
        loadComponent: () =>
          import("./features/dashboard/dashboard.component").then(
            (m) => m.DashboardComponent,
          ),
      },
      {
        path: "usuarios",
        canActivate: [capabilityGuard("users.manage")],
        children: usersRoutes,
      },
      {
        path: "ligas",
        canActivate: [capabilityGuard("leagues.manage")],
        children: leaguesRoutes,
      },
      {
        path: "planes",
        canActivate: [capabilityGuard("plans.manage")],
        children: plansRoutes,
      },
      {
        path: "descuentos",
        canActivate: [capabilityGuard("discounts.manage")],
        children: discountsRoutes,
      },
      {
        path: "facturacion",
        canActivate: [capabilityGuard("billing.view")],
        children: billingRoutes,
      },
      {
        path: "mis-planes",
        canActivate: [capabilityGuard("myPlans.view")],
        children: myPlansRoutes,
      },
      {
        path: "mi-facturacion",
        canActivate: [capabilityGuard("myBilling.view")],
        children: myBillingRoutes,
      },
      {
        path: "torneos",
        canActivate: [capabilityGuard("tournaments.manage")],
        children: tournamentsRoutes,
      },
      {
        path: "jugadores",
        canActivate: [capabilityGuard("players.manage")],
        children: playersRoutes,
      },
      {
        path: "equipos",
        canActivate: [capabilityGuard("teams.manage")],
        children: teamsRoutes,
      },
      {
        path: "arbitros",
        canActivate: [capabilityGuard("referees.manage")],
        children: refereesRoutes,
      },
      {
        path: "canchas",
        canActivate: [capabilityGuard("fields.manage")],
        children: fieldsRoutes,
      },
      ...(environment.features.styleguide
        ? [
            {
              path: "styleguide",
              title: "styleguide.title",
              loadComponent: () =>
                import("./features/styleguide/styleguide.component").then(
                  (m) => m.StyleguideComponent,
                ),
            },
          ]
        : []),
      {
        path: "**",
        title: "notFound.title",
        loadComponent: () =>
          import("./features/not-found/not-found.component").then(
            (m) => m.NotFoundComponent,
          ),
      },
    ],
  },
];
