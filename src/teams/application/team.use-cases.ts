import { v4 as uuidv4 } from "uuid";

import { MatchRepository } from "../../matches/domain/match.repository";
import { PlayerRepository } from "../../players/domain/player.repository";
import { TournamentUseCases } from "../../tournaments/application/tournament.use-cases";
import { PublicTeam } from "../domain/public-team";
import { Team } from "../domain/team";
import { TeamRepository } from "../domain/team.repository";

export class TeamUseCases {
	constructor(
		private readonly teamRepository: TeamRepository,
		private readonly playerRepository: PlayerRepository,
		private readonly tournamentUseCases?: TournamentUseCases,
		private readonly matchRepository?: MatchRepository,
	) {}

	async getAllTeams(tournamentId?: string): Promise<Team[]> {
		let teams = await this.teamRepository.getAll();

		if (tournamentId) {
			teams = teams.filter((t) => t.tournaments.includes(tournamentId));
		}

		// Populate players for each team
		const populatedTeams = await Promise.all(
			teams.map(async (team) => {
				const players = await Promise.all(
					team.playerIds.map((id) => this.playerRepository.findById(id)),
				);

				return {
					...team,
					player: players.filter((p): p is any => p !== null), // Use player property as expected by FE
				};
			}),
		);

		return populatedTeams;
	}

	async getAllPublicTeams(tournamentId?: string): Promise<PublicTeam[]> {
		const teams = await this.teamRepository.getAll();
		const filteredTeams = tournamentId
			? teams.filter((team) => team.tournaments.includes(tournamentId))
			: teams;

		return Promise.all(filteredTeams.map((team) => this.toPublicTeam(team)));
	}

	async getTeamsForUser(
		tournamentId: string | undefined,
		requesterId?: string,
		requesterRole?: string,
	): Promise<Team[] | PublicTeam[]> {
		if (requesterRole === "SUPER_ADMIN") {
			return this.getAllTeams(tournamentId);
		}

		if (
			requesterRole === "TOURNAMENT_ADMIN" &&
			requesterId &&
			tournamentId &&
			this.tournamentUseCases
		) {
			try {
				await this.tournamentUseCases.verifyTournamentOwnership(
					tournamentId,
					requesterId,
					requesterRole,
				);

				return this.getAllTeams(tournamentId);
			} catch {
				return this.getAllPublicTeams(tournamentId);
			}
		}

		return this.getAllPublicTeams(tournamentId);
	}

	async createTeam(
		name: string,
		playerIds: string[],
		tournamentId: string,
		requesterId: string,
		requesterRole: string,
		placeId?: string,
		coach?: string,
		crestUrl?: string,
		kitColor?: string,
		kitPattern?: "solid" | "horizontal-stripes" | "vertical-stripes" | "quartered" | "sash",
		kitColors?: string[],
		formation?: {
			gameFormat: "5" | "7" | "11";
			formationType: string;
			positions: Record<string, string | null>;
		},
		publicRegistration?: boolean,
	): Promise<Team | null> {
		if (this.tournamentUseCases) {
			await this.tournamentUseCases.verifyTournamentOwnership(
				tournamentId,
				requesterId,
				requesterRole,
			);
		}

		for (const playerId of playerIds) {
			const player = await this.playerRepository.findById(playerId);
			if (!player) {
				throw new Error("Player not found");
			}
		}

		const newTeam: Team = {
			id: uuidv4(),
			name,
			playerIds,
			tournaments: [tournamentId],
			placeId,
			coach,
			crestUrl,
			kitColor,
			kitPattern,
			kitColors,
			formation,
			publicRegistration: publicRegistration ?? false,
		};
		await this.teamRepository.save(newTeam);

		if (this.tournamentUseCases) {
			await this.tournamentUseCases.addTeam(tournamentId, newTeam.id);
		}

		return newTeam;
	}

	async getTeamById(id: string): Promise<Team | null> {
		const team = await this.teamRepository.findById(id);
		if (!team) {
			return null;
		}

		return this.populateTeam(team);
	}

	async getPublicTeamById(id: string): Promise<PublicTeam | null> {
		const team = await this.teamRepository.findById(id);

		return team ? this.toPublicTeam(team) : null;
	}

	async getTeamByIdForUser(
		id: string,
		requesterId?: string,
		requesterRole?: string,
	): Promise<Team | PublicTeam | null> {
		const team = await this.teamRepository.findById(id);
		if (!team) {
			return null;
		}

		if (requesterRole === "SUPER_ADMIN") {
			return this.populateTeam(team);
		}

		if (
			requesterRole === "TOURNAMENT_ADMIN" &&
			requesterId &&
			this.tournamentUseCases &&
			team.tournaments.length > 0
		) {
			try {
				await this.tournamentUseCases.verifyTournamentOwnership(
					team.tournaments[0],
					requesterId,
					requesterRole,
				);

				return this.populateTeam(team);
			} catch {
				return this.toPublicTeam(team);
			}
		}

		return this.toPublicTeam(team);
	}

	private async populateTeam(team: Team): Promise<Team> {
		const players = await Promise.all(
			team.playerIds.map((playerId) => this.playerRepository.findById(playerId)),
		);

		return {
			...team,
			player: players.filter((player): player is NonNullable<typeof player> => player !== null),
		};
	}

	private async toPublicTeam(team: Team): Promise<PublicTeam> {
		const players = await Promise.all(
			team.playerIds.map((id) => this.playerRepository.findById(id)),
		);

		return {
			id: team.id,
			name: team.name,
			tournaments: team.tournaments,
			playerCount: team.playerIds.length,
			player: players
				.filter((player): player is NonNullable<typeof player> => player !== null)
				.map(({ id, name, nickname, dorsal, position }) => ({
					id,
					name: nickname || name,
					nickname,
					dorsal,
					position,
				})),
			logo: team.logo,
			placeId: team.placeId,
			crestUrl: team.crestUrl,
			kitColor: team.kitColor,
			kitPattern: team.kitPattern,
			kitColors: team.kitColors,
			publicRegistration: team.publicRegistration,
		};
	}

	async getPublicTeamProfile(
		tournamentId: string,
		teamId: string,
	): Promise<{
		team: Pick<Team, "id" | "name" | "crestUrl" | "kitColor" | "kitPattern" | "kitColors">;
		players: Array<{ displayName: string; dorsal?: number; position?: string }>;
	} | null> {
		const team = await this.teamRepository.findById(teamId);
		if (!team || !team.tournaments.includes(tournamentId)) {
			return null;
		}

		const players = await Promise.all(
			team.playerIds.map((id) => this.playerRepository.findById(id)),
		);

		return {
			team: {
				id: team.id,
				name: team.name,
				crestUrl: team.crestUrl,
				kitColor: team.kitColor,
				kitPattern: team.kitPattern,
				kitColors: team.kitColors,
			},
			players: players
				.filter((player): player is NonNullable<typeof player> => player !== null)
				.map((player) => ({
					displayName: player.nickname || player.name,
					dorsal: player.dorsal,
					position: player.position,
				})),
		};
	}

	async updateTeam(
		id: string,
		name: string,
		requesterId: string,
		requesterRole: string,
		playerIds?: string[],
		placeId?: string,
		coach?: string,
		crestUrl?: string,
		kitColor?: string,
		kitPattern?: "solid" | "horizontal-stripes" | "vertical-stripes" | "quartered" | "sash",
		kitColors?: string[],
		formation?: {
			gameFormat: "5" | "7" | "11";
			formationType: string;
			positions: Record<string, string | null>;
		},
		publicRegistration?: boolean,
	): Promise<Team | null> {
		const team = await this.teamRepository.findById(id);
		if (!team) {
			throw new Error("Team not found");
		}

		// Check ownership of the tournament(s) this team belongs to
		if (this.tournamentUseCases && team.tournaments.length > 0) {
			// For now, assume a team belongs to one tournament for mutation simplified check
			const tournamentId = team.tournaments[0];
			await this.tournamentUseCases.verifyTournamentOwnership(
				tournamentId,
				requesterId,
				requesterRole,
			);
		}

		if (playerIds) {
			for (const playerId of playerIds) {
				const player = await this.playerRepository.findById(playerId);
				if (!player) {
					throw new Error("Player not found");
				}
			}
			team.playerIds = playerIds;
		}

		team.name = name;
		team.placeId = placeId;
		team.coach = coach;
		team.crestUrl = crestUrl;
		team.kitColor = kitColor;
		if (kitPattern !== undefined) {
			team.kitPattern = kitPattern;
		}
		if (kitColors !== undefined) {
			team.kitColors = kitColors;
		}
		if (formation !== undefined) {
			team.formation = formation;
		}
		if (publicRegistration !== undefined) {
			team.publicRegistration = publicRegistration;
		}
		await this.teamRepository.save(team);

		return team;
	}

	async addPlayer(teamId: string, playerId: string): Promise<void> {
		const team = await this.teamRepository.findById(teamId);
		if (!team) {
			throw new Error("Team not found");
		}

		const player = await this.playerRepository.findById(playerId);
		if (!player) {
			throw new Error("Player not found");
		}

		if (!team.playerIds.includes(playerId)) {
			team.playerIds.push(playerId);
			await this.teamRepository.save(team);
		}
	}

	async deleteTeam(id: string, requesterId: string, requesterRole: string): Promise<void> {
		const team = await this.teamRepository.findById(id);
		if (!team) {
			throw new Error("Team not found");
		}

		if (this.tournamentUseCases && team.tournaments.length > 0) {
			const tournamentId = team.tournaments[0];
			await this.tournamentUseCases.verifyTournamentOwnership(
				tournamentId,
				requesterId,
				requesterRole,
			);
		}

		if (this.matchRepository && team.tournaments.length > 0) {
			const tournamentId = team.tournaments[0];
			const matches = await this.matchRepository.getMatchesByTournament(tournamentId);
			const hasMatches = matches.some((match) => match.teamAId === id || match.teamBId === id);
			if (hasMatches) {
				throw new Error("Cannot delete team with existing matches");
			}
		}

		await this.teamRepository.deleteById(id);
	}

	async getTeamPublicInfo(teamId: string): Promise<{
		team: Team;
		players: Array<{
			id: string;
			name: string;
			nickname: string;
			dorsal?: number;
			registered: boolean;
		}>;
	} | null> {
		const team = await this.teamRepository.findById(teamId);
		if (!team || !team.publicRegistration) {
			return null;
		}

		const players = await Promise.all(
			team.playerIds.map(async (id) => {
				const player = await this.playerRepository.findById(id);
				if (!player) {
					return null;
				}

				return {
					id: player.id,
					name: player.name,
					nickname: player.nickname,
					dorsal: player.dorsal,
					registered: !!player.userId,
				};
			}),
		);

		return {
			team,
			players: players.filter((p): p is NonNullable<typeof p> => p !== null),
		};
	}

	async claimPlayer(playerId: string, userId: string): Promise<void> {
		const player = await this.playerRepository.findById(playerId);
		if (!player) {
			throw new Error("Player not found");
		}

		if (player.userId) {
			throw new Error("Player already claimed by another user");
		}

		player.userId = userId;
		await this.playerRepository.update(player);
	}
}
