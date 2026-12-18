import { v4 as uuid } from "uuid";

import { PlayerUseCases } from "../../players/application/player.use-cases";
import { RefereeRepository } from "../../referees/domain/referee.repository";
import { RoundRepository } from "../../rounds/domain/round.repository";
import { EventBus } from "../../shared/events/event-bus";
import { TeamUseCases } from "../../teams/application/team.use-cases";
import { TournamentUseCases } from "../../tournaments/application/tournament.use-cases";
import { Match, MatchResult } from "../domain/match";
import { MatchRepository } from "../domain/match.repository";
import { MatchRefereeAssignedEvent, MatchReminderDueEvent } from "../domain/match-events";
import { isReminderDue } from "../domain/match-reminder-schedule";
import { PublicMatchDetails } from "../domain/public-match-details";

const REMINDER_LOOKAHEAD_MS = 24 * 60 * 60 * 1000;

export class MatchUseCases {
	constructor(
		private readonly matchRepository: MatchRepository,
		private readonly roundRepository: RoundRepository,
		private readonly tournamentUseCases?: TournamentUseCases,
		private readonly refereeRepository?: RefereeRepository,
		private readonly playerUseCases?: PlayerUseCases,
		private readonly teamUseCases?: TeamUseCases,
		private readonly eventBus?: EventBus,
	) {}

	private toMatchEventFields(match: Match, refereeId: string, occurredAt: Date) {
		return {
			occurredAt: occurredAt.toISOString(),
			matchId: match.id,
			tournamentId: match.tournamentId,
			refereeId,
			teamAId: match.teamAId,
			teamBId: match.teamBId,
			date: new Date(match.date).toISOString(),
		};
	}

	private async publishRefereeAssigned(match: Match): Promise<void> {
		if (!this.eventBus || !match.refereeId) {
			return;
		}

		await this.eventBus.publish<MatchRefereeAssignedEvent>({
			type: "match.referee-assigned",
			...this.toMatchEventFields(match, match.refereeId, new Date()),
		});
	}

	async publishDueMatchReminders(now: Date, timeZone: string): Promise<void> {
		if (!this.eventBus) {
			return;
		}

		const matches = await this.matchRepository.getMatchesBetween(
			new Date(now.getTime() - REMINDER_LOOKAHEAD_MS),
			new Date(now.getTime() + REMINDER_LOOKAHEAD_MS),
		);

		for (const match of matches) {
			if (!match.refereeId || !isReminderDue(new Date(match.date), now, timeZone)) {
				continue;
			}

			await this.eventBus.publish<MatchReminderDueEvent>({
				type: "match.reminder-due",
				...this.toMatchEventFields(match, match.refereeId, now),
			});
		}
	}

	private async verifyMatchAccess(
		match: Match,
		requesterId: string,
		requesterRole: string,
		restrictToAssignedReferee: boolean = true,
	): Promise<void> {
		if (this.tournamentUseCases && requesterRole !== "REFEREE") {
			await this.tournamentUseCases.verifyTournamentOwnership(
				match.tournamentId,
				requesterId,
				requesterRole,
			);
		}

		if (requesterRole === "REFEREE") {
			if (!this.refereeRepository) {
				throw new Error("Internal error: Referee repository not provided");
			}
			const referee = await this.refereeRepository.findByUserId(requesterId);
			if (!referee || (restrictToAssignedReferee && match.refereeId !== referee.id)) {
				throw new Error("Unauthorized: You are not the assigned referee for this match");
			}
		}
	}

	async createMatch(
		roundId: string,
		teamAId: string,
		teamBId: string,
		date: Date,
		requesterId: string,
		requesterRole: string,
		placeId?: string,
		refereeId?: string,
		status?: "scheduled" | "live" | "completed",
	): Promise<Match> {
		const round = await this.roundRepository.getRoundById(roundId);
		if (!round) {
			throw new Error("Round not found");
		}

		if (this.tournamentUseCases) {
			await this.tournamentUseCases.verifyTournamentOwnership(
				round.tournamentId,
				requesterId,
				requesterRole,
			);
		}

		const newMatch: Match = {
			id: uuid(),
			tournamentId: round.tournamentId,
			roundId,
			teamAId,
			teamBId,
			date,
			placeId,
			refereeId,
			status: status ?? "scheduled",
			result: null,
			incidents: [],
		};

		const createdMatch = await this.matchRepository.createMatch(newMatch);
		await this.publishRefereeAssigned(createdMatch);

		return createdMatch;
	}

	async getMatchesByTournament(tournamentId: string): Promise<Match[]> {
		return this.matchRepository.getMatchesByTournament(tournamentId);
	}

	async getMatchesByReferee(refereeId: string): Promise<Match[]> {
		return this.matchRepository.getMatchesByReferee(refereeId);
	}

	async getMatchById(id: string): Promise<Match | null> {
		return this.matchRepository.getMatchById(id);
	}

	async getPublicMatchDetails(id: string): Promise<PublicMatchDetails | null> {
		const match = await this.matchRepository.getMatchById(id);
		if (!match) {
			return null;
		}

		const [teamA, teamB, round] = await Promise.all([
			this.teamUseCases?.getTeamById(match.teamAId),
			this.teamUseCases?.getTeamById(match.teamBId),
			this.roundRepository.getRoundById(match.roundId),
		]);

		const incidents = await Promise.all(
			match.incidents.map(async (incident) => {
				const player = await this.playerUseCases?.getPlayerById(incident.playerId);
				const nickname = player?.nickname.trim();

				return {
					type: incident.type,
					minute: incident.minute,
					team: incident.teamId === match.teamAId ? ("home" as const) : ("away" as const),
					playerName: nickname ? player?.nickname : player?.name,
				};
			}),
		);
		const timerStartedAt = match.timerStartedAt ? Date.parse(match.timerStartedAt) : NaN;
		const timerElapsedSeconds =
			(match.timerElapsedSeconds ?? 0) +
			(match.timerRunning && Number.isFinite(timerStartedAt)
				? Math.max(0, Math.floor((Date.now() - timerStartedAt) / 1000))
				: 0);

		return {
			id: match.id,
			tournamentId: match.tournamentId,
			roundName: round?.name,
			date: match.date,
			status: match.status,
			result: match.result,
			homeTeam: {
				id: match.teamAId,
				name: teamA?.name ?? "Home team",
				crestUrl: teamA?.crestUrl,
				kitColor: teamA?.kitColor,
			},
			awayTeam: {
				id: match.teamBId,
				name: teamB?.name ?? "Away team",
				crestUrl: teamB?.crestUrl,
				kitColor: teamB?.kitColor,
			},
			timerElapsedSeconds,
			timerRunning: match.status === "live" && match.timerRunning === true,
			incidents,
		};
	}

	async addResultToMatch(
		id: string,
		result: MatchResult,
		requesterId: string,
		requesterRole: string,
	): Promise<Match | null> {
		const match = await this.getMatchById(id);
		if (!match) {
			throw new Error("Match not found");
		}

		await this.verifyMatchAccess(match, requesterId, requesterRole);

		if (result.scoreA < 0 || result.scoreB < 0) {
			throw new Error("Scores cannot be negative");
		}

		return this.matchRepository.addResultToMatch(id, result);
	}

	async updateMatch(
		id: string,
		requesterId: string,
		requesterRole: string,
		teamAId?: string,
		teamBId?: string,
		date?: Date,
		placeId?: string,
		refereeId?: string,
		status?: "scheduled" | "live" | "completed",
		result?: MatchResult | null,
		incidents?: Match["incidents"],
		notes?: string,
		presentPlayerIds?: string[],
		timerElapsedSeconds?: number,
		timerRunning?: boolean,
		timerStartedAt?: string | null,
	): Promise<Match> {
		const match = await this.matchRepository.getMatchById(id);
		if (!match) {
			throw new Error("Match not found");
		}

		await this.verifyMatchAccess(match, requesterId, requesterRole);

		if (match.status === "completed" && status !== undefined && status !== "completed") {
			throw new Error("Cannot reopen a completed match");
		}

		if (requesterRole === "REFEREE") {
			const isChangingRestrictedFields =
				(teamAId !== undefined && teamAId !== match.teamAId) ||
				(teamBId !== undefined && teamBId !== match.teamBId) ||
				(date !== undefined && new Date(date).getTime() !== new Date(match.date).getTime()) ||
				(placeId !== undefined && placeId !== match.placeId) ||
				(refereeId !== undefined && refereeId !== match.refereeId);

			if (isChangingRestrictedFields) {
				throw new Error(
					"Unauthorized: Referees can only update match status, result, and incidents",
				);
			}
		}

		const isCompletingMatch = status === "completed" && match.status !== "completed";
		const previousIncidents = [...match.incidents];
		const previousRefereeId = match.refereeId;

		if (teamAId) {
			match.teamAId = teamAId;
		}
		if (teamBId) {
			match.teamBId = teamBId;
		}
		if (date) {
			match.date = date;
		}
		if (placeId !== undefined) {
			match.placeId = placeId;
		}
		if (refereeId !== undefined) {
			match.refereeId = refereeId;
		}
		if (status) {
			match.status = status;
		}
		if (result !== undefined) {
			match.result = result;
		}
		if (incidents !== undefined) {
			match.incidents = incidents;
		}
		if (notes !== undefined) {
			match.notes = notes;
		}
		if (presentPlayerIds !== undefined) {
			match.presentPlayerIds = presentPlayerIds;
		}
		if (timerElapsedSeconds !== undefined) {
			match.timerElapsedSeconds = timerElapsedSeconds;
		}
		if (timerRunning !== undefined) {
			match.timerRunning = timerRunning;
		}
		if (timerStartedAt !== undefined) {
			match.timerStartedAt = timerStartedAt;
		}

		await this.matchRepository.updateMatch(match);

		if (match.refereeId && match.refereeId !== previousRefereeId) {
			await this.publishRefereeAssigned(match);
		}

		if (isCompletingMatch && this.playerUseCases && this.teamUseCases) {
			try {
				await this.calculateAndApplyPlayerStatistics(match);
			} catch (error) {
				console.error("Failed to calculate player statistics:", error);
			}
		} else if (match.status === "completed" && incidents !== undefined) {
			await this.syncIncidentStatistics(previousIncidents, match.incidents);
		}

		return match;
	}

	private async calculateAndApplyPlayerStatistics(match: Match): Promise<void> {
		if (!this.playerUseCases || !this.teamUseCases) {
			return;
		}

		const teamA = await this.teamUseCases.getTeamById(match.teamAId);
		const teamB = await this.teamUseCases.getTeamById(match.teamBId);

		const allPlayerIds = [...(teamA?.playerIds ?? []), ...(teamB?.playerIds ?? [])];

		// 1. Add matchesPlayed to all players in both teams
		for (const playerId of allPlayerIds) {
			await this.playerUseCases.updateStatistics(playerId, { matchesPlayed: 1 });
		}

		await this.syncIncidentStatistics([], match.incidents);
	}

	private async syncIncidentStatistics(
		previousIncidents: Match["incidents"],
		nextIncidents: Match["incidents"],
	): Promise<void> {
		if (!this.playerUseCases) {
			return;
		}

		const countIncidents = (incidents: Match["incidents"]) => {
			const counts = new Map<string, { goals: number; yellowCards: number; redCards: number }>();
			for (const incident of incidents) {
				const playerStats = counts.get(incident.playerId) ?? {
					goals: 0,
					yellowCards: 0,
					redCards: 0,
				};
				if (incident.type === "GOAL") {
					playerStats.goals += 1;
				}
				if (incident.type === "YELLOW_CARD") {
					playerStats.yellowCards += 1;
				}
				if (incident.type === "RED_CARD") {
					playerStats.redCards += 1;
				}
				counts.set(incident.playerId, playerStats);
			}

			return counts;
		};

		const previousCounts = countIncidents(previousIncidents);
		const nextCounts = countIncidents(nextIncidents);
		const playerIds = new Set([...previousCounts.keys(), ...nextCounts.keys()]);

		try {
			for (const playerId of playerIds) {
				const previous = previousCounts.get(playerId) ?? {
					goals: 0,
					yellowCards: 0,
					redCards: 0,
				};
				const next = nextCounts.get(playerId) ?? {
					goals: 0,
					yellowCards: 0,
					redCards: 0,
				};
				const delta = {
					goals: next.goals - previous.goals,
					yellowCards: next.yellowCards - previous.yellowCards,
					redCards: next.redCards - previous.redCards,
				};

				if (delta.goals || delta.yellowCards || delta.redCards) {
					await this.playerUseCases.updateStatistics(playerId, delta);
				}
			}
		} catch (error) {
			console.error("Failed to sync player incident statistics:", error);
		}
	}

	async addIncident(
		matchId: string,
		incident: Omit<Match["incidents"][0], "id">,
		requesterId: string,
		requesterRole: string,
	): Promise<Match> {
		const match = await this.matchRepository.getMatchById(matchId);
		if (!match) {
			throw new Error("Match not found");
		}

		await this.verifyMatchAccess(match, requesterId, requesterRole);

		const newIncident = { ...incident, id: uuid() };
		const previousIncidents = [...match.incidents];
		match.incidents.push(newIncident);
		this.applyGoalToResult(match, newIncident, 1);

		await this.matchRepository.updateMatch(match);
		if (match.status === "completed") {
			await this.syncIncidentStatistics(previousIncidents, match.incidents);
		}

		return match;
	}

	private applyGoalToResult(
		match: Match,
		incident: Match["incidents"][number],
		direction: 1 | -1,
	): void {
		if (incident.type !== "GOAL") {
			return;
		}

		if (incident.teamId !== match.teamAId && incident.teamId !== match.teamBId) {
			return;
		}

		const currentResult = match.result ?? { scoreA: 0, scoreB: 0 };
		const nextResult = { ...currentResult };

		if (incident.teamId === match.teamAId) {
			nextResult.scoreA = Math.max(0, currentResult.scoreA + direction);
		} else {
			nextResult.scoreB = Math.max(0, currentResult.scoreB + direction);
		}

		match.result = nextResult;
	}

	async deleteIncident(
		matchId: string,
		incidentId: string,
		requesterId: string,
		requesterRole: string,
	): Promise<Match> {
		const match = await this.matchRepository.getMatchById(matchId);
		if (!match) {
			throw new Error("Match not found");
		}

		await this.verifyMatchAccess(match, requesterId, requesterRole);

		const previousIncidents = [...match.incidents];
		const incidentToDelete = previousIncidents.find((incident) => incident.id === incidentId);
		match.incidents = match.incidents.filter((i) => i.id !== incidentId);
		if (incidentToDelete) {
			this.applyGoalToResult(match, incidentToDelete, -1);
		}

		await this.matchRepository.updateMatch(match);
		if (match.status === "completed") {
			await this.syncIncidentStatistics(previousIncidents, match.incidents);
		}

		return match;
	}

	async deleteMatch(id: string, requesterId: string, requesterRole: string): Promise<void> {
		const match = await this.matchRepository.getMatchById(id);
		if (!match) {
			throw new Error("Match not found");
		}

		if (this.tournamentUseCases) {
			await this.tournamentUseCases.verifyTournamentOwnership(
				match.tournamentId,
				requesterId,
				requesterRole,
			);
		}

		if (match.status === "completed" || match.status === "live") {
			throw new Error("Cannot delete a match that is live or has already been played");
		}

		await this.matchRepository.deleteMatch(id);
	}
}
