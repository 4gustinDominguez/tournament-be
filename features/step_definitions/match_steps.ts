import { Before, Given, Then, When } from "@cucumber/cucumber";
import { expect } from "chai";
import { v4 as uuid } from "uuid";

import { MatchUseCases } from "../../src/matches/application/match.use-cases";
import { Match, MatchResult } from "../../src/matches/domain/match";
import { PublicMatchDetails } from "../../src/matches/domain/public-match-details";
import { PlayerUseCases } from "../../src/players/application/player.use-cases";
import { Player } from "../../src/players/domain/player";
import { InMemoryRoundRepository } from "../../src/rounds/infrastructure/in-memory-round.repository";
import { TeamUseCases } from "../../src/teams/application/team.use-cases";
import { Team } from "../../src/teams/domain/team";
import { TournamentUseCases } from "../../src/tournaments/application/tournament.use-cases";
import { Tournament } from "../../src/tournaments/domain/tournament";
import { repositories } from "./test-repositories";

let matchUseCases: MatchUseCases;
let teamUseCases: TeamUseCases;
let tournamentUseCases: TournamentUseCases;
let roundRepository: InMemoryRoundRepository;
let createdMatch: Match | null = null;
let updatedMatch: Match | null = null;
let playerUseCases: PlayerUseCases;
let tournaments: Tournament[] = [];
let teams: Team[] = [];
let players: Player[] = [];
let lastError: Error | null = null;
let publicMatchDetails: PublicMatchDetails | null = null;

Before(async function () {
	createdMatch = null;
	updatedMatch = null;
	tournaments = [];
	teams = [];
	players = [];
	lastError = null;
	publicMatchDetails = null;

	tournamentUseCases = new TournamentUseCases(repositories.tournament);

	const teamRepository = repositories.team;
	const playerRepository = repositories.player;
	teamUseCases = new TeamUseCases(teamRepository, playerRepository);

	const matchRepository = repositories.match;
	playerUseCases = new PlayerUseCases(
		playerRepository,
		teamUseCases,
		tournamentUseCases,
		matchRepository,
	);
	roundRepository = repositories.round;
	matchUseCases = new MatchUseCases(
		matchRepository,
		roundRepository,
		undefined,
		undefined,
		playerUseCases,
		teamUseCases,
	);
});

Given("a tournament {string} exists", async function (name: string) {
	const tournament = await tournamentUseCases.createTournament(
		name,
		new Date(),
		new Date(),
		"owner-id",
	);
	tournaments.push(tournament);
});

Given("a team {string} exists", async function (name: string) {
	const tournamentId = tournaments[0]?.id || "tournament-id";
	const team = await teamUseCases.createTeam(name, [], tournamentId, "requester", "SUPER_ADMIN");
	if (team) {
		teams.push(team);
	}
});

Given(
	"a player {string} belongs to team {string}",
	async function (playerName: string, teamName: string) {
		const team = teams.find((item) => item.name === teamName);
		if (!team) {
			throw new Error(`Team ${teamName} not found`);
		}
		const player = await playerUseCases.createPlayer(playerName, playerName, team.id);
		players.push(player);
	},
);

Given(
	"a match exists between {string} and {string} in tournament {string}",
	async function (teamAName: string, teamBName: string, tournamentName: string) {
		const teamA = teams.find((t) => t.name === teamAName);
		const teamB = teams.find((t) => t.name === teamBName);
		const tournament = tournaments.find((t) => t.name === tournamentName);

		if (!teamA || !teamB || !tournament) {
			throw new Error("Missing team or tournament for match creation");
		}

		// Create a mock round because createMatch now checks for it
		const roundId = uuid();
		await roundRepository.createRound({
			id: roundId,
			name: "Round 1",
			tournamentId: tournament.id,
			startDate: new Date(),
			endDate: new Date(),
		});

		createdMatch = await matchUseCases.createMatch(
			roundId,
			teamA.id,
			teamB.id,
			new Date(),
			"requester",
			"SUPER_ADMIN",
		);
	},
);

Given("there are no matches", async function () {
	// Matches depend on other entities, so cleaning via Before hook is usually enough.
	// Ensure no matches exist in context if needed.
	createdMatch = null;
});

When("I add the result {int}-{int} to the match", async function (scoreA: number, scoreB: number) {
	if (!createdMatch) {
		throw new Error("No match created");
	}
	const result: MatchResult = { scoreA, scoreB };
	updatedMatch = await matchUseCases.addResultToMatch(
		createdMatch.id,
		result,
		"requester",
		"SUPER_ADMIN",
	);
});

When(
	"I try to add the result {int} to {int} to the match",
	async function (scoreA: number, scoreB: number) {
		try {
			if (!createdMatch) {
				throw new Error("No match created");
			}
			const result: MatchResult = { scoreA, scoreB };
			await matchUseCases.addResultToMatch(createdMatch.id, result, "requester", "SUPER_ADMIN");
		} catch (error: any) {
			lastError = error;
		}
	},
);

When(
	"I try to add result {int}-{int} to a non-existent match",
	async function (scoreA: number, scoreB: number) {
		try {
			const result: MatchResult = { scoreA, scoreB };
			await matchUseCases.addResultToMatch(
				"00000000-0000-0000-0000-000000000000",
				result,
				"requester",
				"SUPER_ADMIN",
			);
		} catch (error: any) {
			lastError = error;
		}
	},
);

Then("I should receive a match error saying {string}", function (message: string) {
	expect(lastError).to.not.be.null;
	expect(lastError?.message).to.equal(message);
});

Then("the match should have the result {int}-{int}", function (scoreA: number, scoreB: number) {
	expect(updatedMatch).to.not.be.null;
	expect(updatedMatch?.result).to.deep.equal({ scoreA, scoreB });
});

When(
	"I update the match between {string} and {string} to be on {string}",
	async function (teamAName: string, teamBName: string, date: string) {
		const teamA = teams.find((t) => t.name === teamAName);
		const teamB = teams.find((t) => t.name === teamBName);
		// Re-fetch matches from repository to be sure
		const allMatches = await matchUseCases.getMatchesByTournament(tournaments[0].id);
		const match = allMatches.find((m) => m.teamAId === teamA?.id && m.teamBId === teamB?.id);

		if (!match || !teamA || !teamB) {
			throw new Error("Match or teams not found");
		}

		await matchUseCases.updateMatch(
			match.id,
			"requester",
			"SUPER_ADMIN",
			teamA.id,
			teamB.id,
			new Date(date),
		);
	},
);

Then(
	"I should see the match between {string} and {string} on {string}",
	async function (teamAName: string, teamBName: string, date: string) {
		const teamA = teams.find((t) => t.name === teamAName);
		const teamB = teams.find((t) => t.name === teamBName);
		const allMatches = await matchUseCases.getMatchesByTournament(tournaments[0].id);
		const match = allMatches.find((m) => m.teamAId === teamA?.id && m.teamBId === teamB?.id);

		expect(match).to.not.be.undefined;
		const foundMatch = match as Match;
		expect(new Date(foundMatch.date).toISOString().split("T")[0]).to.equal(date);
	},
);

When(
	"I delete the match between {string} and {string}",
	async function (teamAName: string, teamBName: string) {
		const teamA = teams.find((t) => t.name === teamAName);
		const teamB = teams.find((t) => t.name === teamBName);
		const allMatches = await matchUseCases.getMatchesByTournament(tournaments[0].id);
		const match = allMatches.find((m) => m.teamAId === teamA?.id && m.teamBId === teamB?.id);

		if (!match) {
			throw new Error("Match not found");
		}

		await matchUseCases.deleteMatch(match.id, "requester", "SUPER_ADMIN");
	},
);

When("the match is completed", async function () {
	if (!createdMatch) {
		throw new Error("No match created");
	}
	updatedMatch = await matchUseCases.updateMatch(
		createdMatch.id,
		"requester",
		"SUPER_ADMIN",
		createdMatch.teamAId,
		createdMatch.teamBId,
		createdMatch.date,
		undefined,
		undefined,
		"completed",
	);
});

When("I try to reopen the completed match", async function () {
	if (!createdMatch) {
		throw new Error("No match created");
	}

	try {
		await matchUseCases.updateMatch(
			createdMatch.id,
			"requester",
			"SUPER_ADMIN",
			undefined,
			undefined,
			undefined,
			undefined,
			undefined,
			"scheduled",
		);
	} catch (error: unknown) {
		lastError = error instanceof Error ? error : new Error(String(error));
	}
});

When(
	"I add a {string} incident for {string} in team {string} at minute {int}",
	async function (
		type: Match["incidents"][number]["type"],
		playerName: string,
		teamName: string,
		minute: number,
	) {
		if (!createdMatch) {
			throw new Error("No match created");
		}
		const player = players.find((item) => item.name === playerName);
		const team = teams.find((item) => item.name === teamName);
		if (!player || !team) {
			throw new Error("Player or team not found");
		}

		updatedMatch = await matchUseCases.addIncident(
			createdMatch.id,
			{ type, playerId: player.id, teamId: team.id, minute },
			"requester",
			"SUPER_ADMIN",
		);
	},
);

When("I delete the last added incident", async function () {
	if (!createdMatch) {
		throw new Error("No incident has been added");
	}
	const match = await matchUseCases.getMatchById(createdMatch.id);
	const incidentId = match?.incidents.at(-1)?.id;
	if (!incidentId) {
		throw new Error("No incident has been added");
	}
	updatedMatch = await matchUseCases.deleteIncident(
		createdMatch.id,
		incidentId,
		"requester",
		"SUPER_ADMIN",
	);
});

When("I request public details of the match", async function () {
	if (!createdMatch) {
		throw new Error("No match created");
	}

	const match = await matchUseCases.getMatchById(createdMatch.id);
	if (!match) {
		throw new Error("Match not found");
	}
	match.notes = "Private acta text must not be public";
	await repositories.match.updateMatch(match);

	publicMatchDetails = await matchUseCases.getPublicMatchDetails(createdMatch.id);
});

Then(
	"public match details should show the goal by {string} and hide private fields",
	function (playerName: string) {
		expect(publicMatchDetails?.incidents).to.deep.include({
			type: "GOAL",
			minute: 12,
			team: "home",
			playerName,
		});
		const publicMatchJson = JSON.stringify(publicMatchDetails);
		expect(publicMatchJson).not.to.include("Private acta text");
		expect(publicMatchJson).not.to.include("playerId");
		expect(publicMatchJson).not.to.include("userId");
		expect(publicMatchJson).not.to.include("statistics");
	},
);

Then(
	"player {string} statistics should be {int} matches, {int} goals, {int} yellow cards, and {int} red cards",
	async function (
		playerName: string,
		matchesPlayed: number,
		goals: number,
		yellowCards: number,
		redCards: number,
	) {
		const player = players.find((item) => item.name === playerName);
		if (!player) {
			throw new Error(`Player ${playerName} not found`);
		}
		const updatedPlayer = await repositories.player.findById(player.id);
		expect(updatedPlayer?.statistics).to.include({
			matchesPlayed,
			goals,
			yellowCards,
			redCards,
		});
	},
);

When(
	"I try to delete the match between {string} and {string}",
	async function (teamAName: string, teamBName: string) {
		const teamA = teams.find((t) => t.name === teamAName);
		const teamB = teams.find((t) => t.name === teamBName);
		const allMatches = await matchUseCases.getMatchesByTournament(tournaments[0].id);
		const match = allMatches.find((m) => m.teamAId === teamA?.id && m.teamBId === teamB?.id);

		if (!match) {
			throw new Error("Match not found");
		}

		try {
			await matchUseCases.deleteMatch(match.id, "requester", "SUPER_ADMIN");
		} catch (error: any) {
			lastError = error;
		}
	},
);

Then(
	"I should not see a match between {string} and {string} in tournament {string}",
	async function (teamAName: string, teamBName: string, tournamentName: string) {
		const teamA = teams.find((t) => t.name === teamAName);
		const teamB = teams.find((t) => t.name === teamBName);
		const tournament = tournaments.find((t) => t.name === tournamentName);
		if (!tournament) {
			throw new Error("Tournament not found");
		}

		const allMatches = await matchUseCases.getMatchesByTournament(tournament.id);
		const match = allMatches.find((m) => m.teamAId === teamA?.id && m.teamBId === teamB?.id);

		expect(match).to.be.undefined;
	},
);
