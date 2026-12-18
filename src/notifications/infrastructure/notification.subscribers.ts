import {
	MatchRefereeAssignedEvent,
	MatchReminderDueEvent,
} from "../../matches/domain/match-events";
import { RefereeRepository } from "../../referees/domain/referee.repository";
import { EventBus } from "../../shared/events/event-bus";
import { TeamUseCases } from "../../teams/application/team.use-cases";
import { NotificationUseCases } from "../application/notification.use-cases";
import { NotificationEventType } from "../domain/notification";

export interface NotificationSubscriberDependencies {
	refereeRepository: RefereeRepository;
	teamUseCases: TeamUseCases;
}

export function registerNotificationSubscribers(
	eventBus: EventBus,
	notificationUseCases: NotificationUseCases,
	{ refereeRepository, teamUseCases }: NotificationSubscriberDependencies,
): void {
	async function notifyReferee(
		event: MatchRefereeAssignedEvent | MatchReminderDueEvent,
		type: NotificationEventType,
	): Promise<void> {
		const referee = await refereeRepository.findById(event.refereeId);
		if (!referee?.userId) {
			return;
		}

		const [teamA, teamB] = await Promise.all([
			teamUseCases.getTeamById(event.teamAId),
			teamUseCases.getTeamById(event.teamBId),
		]);

		await notificationUseCases.publish({
			type,
			aggregateId: event.matchId,
			tournamentId: event.tournamentId,
			recipientUserId: referee.userId,
			payload: {
				teamAName: teamA?.name ?? "",
				teamBName: teamB?.name ?? "",
				date: event.date,
			},
		});
	}

	eventBus.subscribe<MatchRefereeAssignedEvent>("match.referee-assigned", (event) =>
		notifyReferee(event, "match.assigned"),
	);
	eventBus.subscribe<MatchReminderDueEvent>("match.reminder-due", (event) =>
		notifyReferee(event, "match.reminder"),
	);
}
