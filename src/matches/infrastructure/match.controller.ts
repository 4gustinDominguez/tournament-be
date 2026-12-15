import { Request, Response } from "express";
import { ZodError } from "zod";

import { UserRole } from "../../auth/domain/user";
import { MatchUseCases } from "../application/match.use-cases";
import { Match } from "../domain/match";
import {
	addMatchIncidentSchema,
	addResultSchema,
	createMatchSchema,
	updateMatchSchema,
} from "../domain/match.validator";

interface AuthUser {
	id: string;
	email: string;
	role: UserRole;
}

interface AuthRequest extends Request {
	user?: AuthUser;
}

export class MatchController {
	constructor(private readonly matchUseCases: MatchUseCases) {}

	private canViewPrivateMatchData(req: Request): boolean {
		const user = (req as AuthRequest).user;

		return (
			user?.role === UserRole.SUPER_ADMIN ||
			user?.role === UserRole.TOURNAMENT_ADMIN ||
			user?.role === UserRole.REFEREE
		);
	}

	private toPublicMatch(match: Match) {
		return {
			id: match.id,
			tournamentId: match.tournamentId,
			roundId: match.roundId,
			teamAId: match.teamAId,
			teamBId: match.teamBId,
			refereeId: match.refereeId,
			result: match.result,
			status: match.status,
			date: match.date,
			placeId: match.placeId,
			incidents: match.incidents.map(({ id, type, playerId, minute, teamId }) => ({
				id,
				type,
				playerId,
				minute,
				teamId,
			})),
			timerElapsedSeconds: match.timerElapsedSeconds,
			timerRunning: match.timerRunning,
		};
	}

	async createMatch(req: Request, res: Response): Promise<void> {
		try {
			const user = (req as AuthRequest).user;
			if (!user) {
				res.status(401).json({ message: "Unauthorized" });

				return;
			}
			const { roundId } = req.params;
			const matchData = createMatchSchema.parse(req.body);

			const newMatch = await this.matchUseCases.createMatch(
				roundId,
				matchData.teamAId,
				matchData.teamBId,
				new Date(matchData.date),
				user.id,
				user.role,
				matchData.placeId,
				matchData.refereeId,
				matchData.status,
			);

			res.status(201).json(newMatch);
		} catch (error: unknown) {
			if (error instanceof ZodError) {
				res.status(400).json({ message: "Validation error", errors: error });
			} else if (error instanceof Error && error.message.includes("Unauthorized")) {
				res.status(403).json({ message: error.message });
			} else {
				res.status(400).json({ message: error instanceof Error ? error.message : String(error) });
			}
		}
	}

	async getMatchesByTournament(req: Request, res: Response): Promise<void> {
		try {
			const { tournamentId } = req.params;
			const matches = await this.matchUseCases.getMatchesByTournament(tournamentId);
			res.json(
				this.canViewPrivateMatchData(req)
					? matches
					: matches.map((match) => this.toPublicMatch(match)),
			);
		} catch (error: unknown) {
			res.status(400).json({ message: error instanceof Error ? error.message : String(error) });
		}
	}

	async getMatchesByReferee(req: Request, res: Response): Promise<void> {
		try {
			const { refereeId } = req.params;
			const matches = await this.matchUseCases.getMatchesByReferee(refereeId);
			res.json(
				this.canViewPrivateMatchData(req)
					? matches
					: matches.map((match) => this.toPublicMatch(match)),
			);
		} catch (error: unknown) {
			res.status(400).json({ message: error instanceof Error ? error.message : String(error) });
		}
	}

	async getMatchById(req: Request, res: Response): Promise<void> {
		try {
			const { id } = req.params;
			const match = await this.matchUseCases.getMatchById(id);

			if (match) {
				res.json(this.canViewPrivateMatchData(req) ? match : this.toPublicMatch(match));
			} else {
				res.status(404).json({ message: "Match not found" });
			}
		} catch (error: unknown) {
			res.status(400).json({ message: error instanceof Error ? error.message : String(error) });
		}
	}

	async getPublicMatchDetails(req: Request, res: Response): Promise<void> {
		try {
			const { tournamentId, matchId } = req.params;
			const match = await this.matchUseCases.getPublicMatchDetails(matchId);

			if (!match || match.tournamentId !== tournamentId) {
				res.status(404).json({ message: "Match not found in this tournament" });

				return;
			}

			res.json(match);
		} catch (error: unknown) {
			res.status(500).json({
				message: "Error fetching public match details",
				error: error instanceof Error ? error.message : String(error),
			});
		}
	}

	async addResultToMatch(req: Request, res: Response): Promise<void> {
		try {
			const user = (req as AuthRequest).user;
			if (!user) {
				res.status(401).json({ message: "Unauthorized" });

				return;
			}
			const { id } = req.params;
			const result = addResultSchema.parse(req.body);
			const updatedMatch = await this.matchUseCases.addResultToMatch(
				id,
				result,
				user.id,
				user.role,
			);

			if (updatedMatch) {
				res.json(updatedMatch);
			} else {
				res.status(404).json({ message: "Match not found" });
			}
		} catch (error: unknown) {
			if (error instanceof ZodError) {
				res.status(400).json({ message: "Validation error", errors: error });
			} else if (error instanceof Error && error.message.includes("Unauthorized")) {
				res.status(403).json({ message: error.message });
			} else {
				res.status(400).json({ message: error instanceof Error ? error.message : String(error) });
			}
		}
	}

	async updateMatch(req: Request, res: Response): Promise<void> {
		try {
			const user = (req as AuthRequest).user;
			if (!user) {
				res.status(401).json({ message: "Unauthorized" });

				return;
			}
			const { id } = req.params;
			const parsed = updateMatchSchema.parse(req.body);
			const {
				teamAId,
				teamBId,
				date,
				placeId,
				refereeId,
				status,
				result,
				incidents,
				notes,
				presentPlayerIds,
				timerElapsedSeconds,
				timerRunning,
				timerStartedAt,
			} = parsed;

			const updatedMatch = await this.matchUseCases.updateMatch(
				id,
				user.id,
				user.role,
				teamAId,
				teamBId,
				date ? new Date(date) : undefined,
				placeId,
				refereeId,
				status,
				result ?? undefined,
				incidents ?? undefined,
				notes ?? undefined,
				presentPlayerIds ?? undefined,
				timerElapsedSeconds,
				timerRunning,
				timerStartedAt,
			);

			res.json({ ...updatedMatch, _debug: { result } });
		} catch (error: unknown) {
			if (error instanceof ZodError) {
				res.status(400).json({ message: "Validation error", errors: error });
			} else if (error instanceof Error && error.message.includes("Unauthorized")) {
				res.status(403).json({ message: error.message });
			} else if (error instanceof Error && error.message === "Match not found") {
				res.status(404).json({ message: error.message });
			} else {
				res.status(400).json({ message: error instanceof Error ? error.message : String(error) });
			}
		}
	}

	async addMatchIncident(req: Request, res: Response): Promise<void> {
		try {
			const user = (req as AuthRequest).user;
			if (!user) {
				res.status(401).json({ message: "Unauthorized" });

				return;
			}
			const { id } = req.params;
			const incidentData = addMatchIncidentSchema.parse(req.body);

			const updatedMatch = await this.matchUseCases.addIncident(
				id,
				incidentData,
				user.id,
				user.role,
			);

			res.json(updatedMatch);
		} catch (error: unknown) {
			if (error instanceof ZodError) {
				res.status(400).json({ message: "Validation error", errors: error });
			} else if (error instanceof Error && error.message.includes("Unauthorized")) {
				res.status(403).json({ message: error.message });
			} else if (error instanceof Error && error.message === "Match not found") {
				res.status(404).json({ message: error.message });
			} else {
				res.status(400).json({ message: error instanceof Error ? error.message : String(error) });
			}
		}
	}

	async deleteMatchIncident(req: Request, res: Response): Promise<void> {
		try {
			const user = (req as AuthRequest).user;
			if (!user) {
				res.status(401).json({ message: "Unauthorized" });

				return;
			}
			const { id, incidentId } = req.params;

			const updatedMatch = await this.matchUseCases.deleteIncident(
				id,
				incidentId,
				user.id,
				user.role,
			);

			res.json(updatedMatch);
		} catch (error: unknown) {
			if (error instanceof Error && error.message.includes("Unauthorized")) {
				res.status(403).json({ message: error.message });
			} else if (error instanceof Error && error.message === "Match not found") {
				res.status(404).json({ message: error.message });
			} else {
				res.status(400).json({ message: error instanceof Error ? error.message : String(error) });
			}
		}
	}

	async deleteMatch(req: Request, res: Response): Promise<void> {
		try {
			const user = (req as AuthRequest).user;
			if (!user) {
				res.status(401).json({ message: "Unauthorized" });

				return;
			}
			const { id } = req.params;
			await this.matchUseCases.deleteMatch(id, user.id, user.role);
			res.status(204).send();
		} catch (error: unknown) {
			if (error instanceof Error && error.message.includes("Unauthorized")) {
				res.status(403).json({ message: error.message });
			} else {
				res.status(400).json({ message: error instanceof Error ? error.message : String(error) });
			}
		}
	}
}
