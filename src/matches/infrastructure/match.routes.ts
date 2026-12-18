import { Router } from "express";

import { UserRole } from "../../auth/domain/user";
import {
	hasRole,
	isAuthenticated,
	optionalAuthentication,
} from "../../auth/infrastructure/auth.middleware";
import { playerUseCases } from "../../players/infrastructure/player.routes";
import { appEventBus } from "../../shared/events/app-event-bus";
import { repositories, usingPostgres } from "../../shared/infrastructure/repository.factory";
import { teamUseCases } from "../../teams/infrastructure/team.routes";
import { tournamentUseCases } from "../../tournaments/infrastructure/tournament.routes";
import { MatchUseCases } from "../application/match.use-cases";
import { DEFAULT_NOTIFICATION_TIMEZONE } from "../domain/match-reminder-schedule";
import { MatchController } from "./match.controller";

const REMINDER_CHECK_INTERVAL_MS = 15 * 60 * 1000;

const router = Router();

// Repositories
const matchRepository = repositories.match;
const roundRepository = repositories.round;
const refereeRepository = repositories.referee;

// Use Cases
const matchUseCases = new MatchUseCases(
	matchRepository,
	roundRepository,
	tournamentUseCases,
	refereeRepository,
	playerUseCases,
	teamUseCases,
	appEventBus,
);

// Reminders run in-process; they pause while the free host sleeps (best effort).
export function startMatchReminderScheduler(): void {
	if (!usingPostgres) {
		return;
	}

	const timeZone = process.env.NOTIFICATION_TIMEZONE ?? DEFAULT_NOTIFICATION_TIMEZONE;

	setInterval(() => {
		matchUseCases.publishDueMatchReminders(new Date(), timeZone).catch((error: unknown) => {
			console.error("[notifications] Failed to send match reminders:", error);
		});
	}, REMINDER_CHECK_INTERVAL_MS);
}

// Controller
const matchController = new MatchController(matchUseCases);

// Routes
router.post(
	"/rounds/:roundId/matches",
	isAuthenticated,
	hasRole([UserRole.SUPER_ADMIN, UserRole.TOURNAMENT_ADMIN]),
	matchController.createMatch.bind(matchController),
);
router.get(
	"/tournaments/:tournamentId/matches",
	optionalAuthentication,
	matchController.getMatchesByTournament.bind(matchController),
);
router.get(
	"/tournaments/:tournamentId/matches/:matchId/public-details",
	matchController.getPublicMatchDetails.bind(matchController),
);
router.get(
	"/referees/:refereeId/matches",
	optionalAuthentication,
	matchController.getMatchesByReferee.bind(matchController),
);
router.get(
	"/matches/:id",
	optionalAuthentication,
	matchController.getMatchById.bind(matchController),
);
router.put(
	"/matches/:id/result",
	isAuthenticated,
	hasRole([UserRole.SUPER_ADMIN, UserRole.TOURNAMENT_ADMIN, UserRole.REFEREE]),
	matchController.addResultToMatch.bind(matchController),
);
router.put(
	"/matches/:id",
	isAuthenticated,
	hasRole([UserRole.SUPER_ADMIN, UserRole.TOURNAMENT_ADMIN, UserRole.REFEREE]),
	matchController.updateMatch.bind(matchController),
);
router.delete(
	"/matches/:id",
	isAuthenticated,
	hasRole([UserRole.SUPER_ADMIN, UserRole.TOURNAMENT_ADMIN]),
	matchController.deleteMatch.bind(matchController),
);
router.post(
	"/matches/:id/incidents",
	isAuthenticated,
	hasRole([UserRole.SUPER_ADMIN, UserRole.TOURNAMENT_ADMIN, UserRole.REFEREE]),
	matchController.addMatchIncident.bind(matchController),
);
router.delete(
	"/matches/:id/incidents/:incidentId",
	isAuthenticated,
	hasRole([UserRole.SUPER_ADMIN, UserRole.TOURNAMENT_ADMIN, UserRole.REFEREE]),
	matchController.deleteMatchIncident.bind(matchController),
);

export default router;
