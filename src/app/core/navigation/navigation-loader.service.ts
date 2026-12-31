import { computed, inject, Service } from "@angular/core";
import { CurrentUserService } from "../user/current-user.service";
import { filterNavigation } from "./navigation-filter";
import { NavigationItem } from "./navigation-item.interface";

/**
 * Every entry of the menu. `capability` decides who sees it (see
 * `role-capabilities.ts`); leave it out for entries any signed-in user can use.
 * Labels are translation keys (see assets/i18n).
 */
const NAVIGATION: NavigationItem[] = [
  {
    type: "subheading",
    label: "nav.main",
    children: [
      {
        type: "link",
        label: "nav.dashboard",
        route: "/dashboard",
        icon: "mat:dashboard",
        routerLinkActiveOptions: { exact: true },
      },
      {
        type: "dropdown",
        label: "nav.users",
        icon: "mat:manage_accounts",
        capability: "users.manage",
        children: [
          {
            type: "link",
            label: "nav.manage",
            route: "/dashboard/usuarios",
          },
        ],
      },
      {
        type: "dropdown",
        label: "nav.leagues",
        icon: "mat:sports_soccer",
        capability: "leagues.manage",
        children: [
          {
            type: "link",
            label: "nav.manage",
            route: "/dashboard/ligas",
          },
        ],
      },
      {
        type: "dropdown",
        label: "nav.plans",
        icon: "mat:sell",
        capability: "plans.manage",
        children: [
          {
            type: "link",
            label: "nav.manage",
            route: "/dashboard/planes",
          },
        ],
      },
      {
        type: "dropdown",
        label: "nav.discounts",
        icon: "mat:percent",
        capability: "discounts.manage",
        children: [
          {
            type: "link",
            label: "nav.manage",
            route: "/dashboard/descuentos",
          },
        ],
      },
      {
        type: "dropdown",
        label: "nav.billing",
        icon: "mat:receipt_long",
        capability: "billing.view",
        children: [
          {
            type: "link",
            label: "nav.manage",
            route: "/dashboard/facturacion",
            routerLinkActiveOptions: { exact: true },
          },
          {
            type: "link",
            label: "nav.upcoming",
            route: "/dashboard/facturacion/proximos",
          },
        ],
      },
      {
        type: "link",
        label: "nav.myPlans",
        route: "/dashboard/mis-planes",
        icon: "mat:sell",
        capability: "myPlans.view",
      },
      {
        type: "dropdown",
        label: "nav.billing",
        icon: "mat:receipt_long",
        capability: "myBilling.view",
        children: [
          {
            type: "link",
            label: "nav.manage",
            route: "/dashboard/mi-facturacion/gestion",
          },
          {
            type: "link",
            label: "nav.upcoming",
            route: "/dashboard/mi-facturacion/proximos-cobros",
          },
        ],
      },
      {
        type: "dropdown",
        label: "nav.tournaments",
        icon: "mat:emoji_events",
        capability: "tournaments.manage",
        children: [
          {
            type: "link",
            label: "nav.manage",
            route: "/dashboard/torneos",
            routerLinkActiveOptions: { exact: true },
          },
          {
            type: "link",
            label: "nav.registrations",
            route: "/dashboard/torneos/inscripciones",
            capability: "registrations.manage",
          },
          {
            type: "link",
            label: "nav.rosters",
            route: "/dashboard/torneos/plantillas",
            capability: "rosters.manage",
          },
          {
            type: "link",
            label: "nav.groups",
            route: "/dashboard/torneos/grupos",
            capability: "groups.manage",
          },
          {
            type: "link",
            label: "nav.schedule",
            route: "/dashboard/torneos/calendario",
            capability: "groups.manage",
          },
          {
            type: "link",
            label: "nav.sanctions",
            route: "/dashboard/torneos/sanciones",
            capability: "sanctions.manage",
          },
          {
            type: "link",
            label: "nav.statistics",
            route: "/dashboard/torneos/estadisticas",
            capability: "groups.manage",
          },
          {
            type: "link",
            label: "nav.history",
            route: "/dashboard/torneos/historial",
            capability: "groups.manage",
          },
        ],
      },
      {
        type: "dropdown",
        label: "nav.players",
        icon: "mat:sports_soccer",
        capability: "players.manage",
        children: [
          {
            type: "link",
            label: "nav.list",
            route: "/dashboard/jugadores",
          },
        ],
      },
      {
        type: "dropdown",
        label: "nav.teams",
        icon: "mat:groups",
        capability: "teams.manage",
        children: [
          {
            type: "link",
            label: "nav.manage",
            route: "/dashboard/equipos",
          },
        ],
      },
      {
        type: "dropdown",
        label: "nav.referees",
        icon: "mat:sports",
        capability: "referees.manage",
        children: [
          {
            type: "link",
            label: "nav.manage",
            route: "/dashboard/arbitros",
          },
        ],
      },
      {
        type: "dropdown",
        label: "nav.fields",
        icon: "mat:stadium",
        capability: "fields.manage",
        children: [
          {
            type: "link",
            label: "nav.manage",
            route: "/dashboard/canchas",
          },
        ],
      },
    ],
  },
];

@Service()
export class NavigationLoaderService {
  private readonly currentUser = inject(CurrentUserService);

  /** Recomputed when the signed-in user (and so their roles) changes */
  readonly items = computed(() =>
    filterNavigation(NAVIGATION, (capability) =>
      this.currentUser.can(capability),
    ),
  );
}
