import { Pool } from "pg";

import { Match, MatchResult } from "../domain/match";
import { MatchRepository } from "../domain/match.repository";

function toMatch(row: any): Match {
	return {
		id: row.id,
		tournamentId: row.tournament_id,
		roundId: row.round_id,
		teamAId: row.team_a_id,
		teamBId: row.team_b_id,
		refereeId: row.referee_id,
		result:
			row.score_a !== null && row.score_b !== null
				? { scoreA: row.score_a, scoreB: row.score_b }
				: null,
		status: row.status,
		date: row.date,
		placeId: row.place_id,
		incidents: row.incidents ?? [],
		notes: row.notes,
		presentPlayerIds: row.present_player_ids ?? [],
		timerElapsedSeconds: row.timer_elapsed_seconds ?? 0,
		timerRunning: row.timer_running ?? false,
		timerStartedAt: row.timer_started_at ?? null,
	};
}

export class PostgresMatchRepository implements MatchRepository {
	constructor(private readonly pool: Pool) {}

	async createMatch(match: Match): Promise<Match> {
		await this.pool.query(
			`INSERT INTO matches (id, tournament_id, round_id, team_a_id, team_b_id, referee_id, score_a, score_b, status, date, place_id, incidents, notes, present_player_ids, timer_elapsed_seconds, timer_running, timer_started_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14::jsonb, $15, $16, $17)
       ON CONFLICT (id) DO NOTHING`,
			[
				match.id,
				match.tournamentId,
				match.roundId,
				match.teamAId,
				match.teamBId,
				match.refereeId,
				match.result?.scoreA ?? null,
				match.result?.scoreB ?? null,
				match.status,
				match.date,
				match.placeId,
				JSON.stringify(match.incidents),
				match.notes,
				JSON.stringify(match.presentPlayerIds ?? []),
				match.timerElapsedSeconds ?? 0,
				match.timerRunning ?? false,
				match.timerStartedAt ?? null,
			],
		);

		return match;
	}

	async getMatchesByTournament(tournamentId: string): Promise<Match[]> {
		const { rows } = await this.pool.query("SELECT * FROM matches WHERE tournament_id = $1", [
			tournamentId,
		]);

		return rows.map(toMatch);
	}

	async getMatchesByReferee(refereeId: string): Promise<Match[]> {
		const { rows } = await this.pool.query("SELECT * FROM matches WHERE referee_id = $1", [
			refereeId,
		]);

		return rows.map(toMatch);
	}

	async getMatchesBetween(from: Date, to: Date): Promise<Match[]> {
		const { rows } = await this.pool.query(
			"SELECT * FROM matches WHERE status = 'scheduled' AND date BETWEEN $1 AND $2",
			[from.toISOString(), to.toISOString()],
		);

		return rows.map(toMatch);
	}

	async getMatchesByTeamIds(teamIds: string[]): Promise<Match[]> {
		if (teamIds.length === 0) {
			return [];
		}
		const { rows } = await this.pool.query(
			"SELECT * FROM matches WHERE team_a_id = ANY($1) OR team_b_id = ANY($1)",
			[teamIds],
		);

		return rows.map(toMatch);
	}

	async getMatchById(id: string): Promise<Match | null> {
		const { rows } = await this.pool.query("SELECT * FROM matches WHERE id = $1", [id]);

		return rows[0] ? toMatch(rows[0]) : null;
	}

	async addResultToMatch(id: string, result: MatchResult): Promise<Match | null> {
		const { rows } = await this.pool.query(
			"UPDATE matches SET score_a = $2, score_b = $3 WHERE id = $1 RETURNING *",
			[id, result.scoreA, result.scoreB],
		);

		return rows[0] ? toMatch(rows[0]) : null;
	}

	async updateMatch(match: Match): Promise<void> {
		await this.pool.query(
			`UPDATE matches SET
         tournament_id = $2, round_id = $3, team_a_id = $4, team_b_id = $5,
         referee_id = $6, score_a = $7, score_b = $8, status = $9,
         date = $10, place_id = $11, incidents = $12::jsonb, notes = $13,
         present_player_ids = $14::jsonb,
         timer_elapsed_seconds = $15, timer_running = $16, timer_started_at = $17
       WHERE id = $1`,
			[
				match.id,
				match.tournamentId,
				match.roundId,
				match.teamAId,
				match.teamBId,
				match.refereeId,
				match.result?.scoreA ?? null,
				match.result?.scoreB ?? null,
				match.status,
				match.date,
				match.placeId,
				JSON.stringify(match.incidents),
				match.notes,
				JSON.stringify(match.presentPlayerIds ?? []),
				match.timerElapsedSeconds ?? 0,
				match.timerRunning ?? false,
				match.timerStartedAt ?? null,
			],
		);
	}

	async deleteMatch(id: string): Promise<void> {
		await this.pool.query("DELETE FROM matches WHERE id = $1", [id]);
	}
}
