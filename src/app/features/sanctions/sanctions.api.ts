import { HttpClient, HttpContext, httpResource } from "@angular/common/http";
import { inject, Service, Signal } from "@angular/core";
import { SKIP_ERROR_NOTIFICATION } from "../../core/http/error.interceptor";
import { paginatedResource } from "../../core/http/paginated-resource";
import { LeagueContextService } from "../../core/league-context/league-context.service";
import {
  Sanction,
  SanctionableTeam,
  SanctionBody,
  SanctionsQuery,
  SanctionView,
} from "./sanction.model";

/**
 * Sanctions of a tournament of the active league
 * (`/leagues/{id}/tournaments/{id}/sanctions`; the backend authorizes them).
 * Writes skip the generic error notification: the dialogs show the backend's
 * message.
 */
@Service()
export class SanctionsApi {
  private readonly http = inject(HttpClient);
  private readonly league = inject(LeagueContextService);

  private readonly ownErrors = {
    context: new HttpContext().set(SKIP_ERROR_NOTIFICATION, true),
  };

  private url(tournamentId: number, path: string): string | undefined {
    return this.league.leagueApi(`/tournaments/${tournamentId}${path}`);
  }

  /** A page of active or past sanctions; waits while no tournament is picked */
  list(
    tournamentId: Signal<number | undefined>,
    view: Signal<SanctionView>,
    query: Signal<SanctionsQuery>,
  ) {
    return paginatedResource<Sanction, SanctionsQuery>(
      () => {
        const id = tournamentId();

        return id === undefined ? undefined : this.url(id, "/sanctions");
      },
      query,
      ({ search, team, origin }): Record<string, string | number> => ({
        view: view(),
        ...(search ? { search } : {}),
        ...(team ? { registration_id: team } : {}),
        ...(origin ? { origin } : {}),
      }),
    );
  }

  /** Both teams of a played match, with the players that can be sanctioned */
  players(tournamentId: number, matchId: number) {
    return httpResource<{ teams: SanctionableTeam[] }>(() =>
      this.url(tournamentId, `/matches/${matchId}/sanctionable-players`),
    );
  }

  create(
    tournamentId: number,
    matchId: number,
    playerId: number,
    body: SanctionBody,
  ) {
    return this.http.post<Sanction>(
      this.url(tournamentId, `/matches/${matchId}/sanctions`) ?? "",
      { player_id: playerId, ...body },
      this.ownErrors,
    );
  }

  update(tournamentId: number, sanctionId: number, body: SanctionBody) {
    return this.http.put<Sanction>(
      this.url(tournamentId, `/sanctions/${sanctionId}`) ?? "",
      body,
      this.ownErrors,
    );
  }

  /** Ends the sanction before its time; it stays in the history */
  lift(tournamentId: number, sanctionId: number, reason: string) {
    return this.http.post<Sanction>(
      this.url(tournamentId, `/sanctions/${sanctionId}/lift`) ?? "",
      { reason: reason.trim() },
      this.ownErrors,
    );
  }
}
