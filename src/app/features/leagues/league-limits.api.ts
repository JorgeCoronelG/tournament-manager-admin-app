import { httpResource } from "@angular/common/http";
import { inject, Service } from "@angular/core";
import { LeagueContextService } from "../../core/league-context/league-context.service";
import { LeagueLimits } from "./league.model";

/** The plans of a league and how much of them it uses (`GET /leagues/{id}/limits`) */
@Service()
export class LeagueLimitsApi {
  private readonly league = inject(LeagueContextService);

  /** The limits of the active league; waits while there is none */
  ofActiveLeague() {
    return httpResource<LeagueLimits>(() => this.league.leagueApi("/limits"));
  }
}
