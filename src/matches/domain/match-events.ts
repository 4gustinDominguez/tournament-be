import { DomainEvent } from "../../shared/events/event-bus";

interface MatchEventFields {
	matchId: string;
	tournamentId: string;
	refereeId: string;
	teamAId: string;
	teamBId: string;
	date: string;
}

export interface MatchRefereeAssignedEvent extends DomainEvent, MatchEventFields {
	type: "match.referee-assigned";
}

export interface MatchReminderDueEvent extends DomainEvent, MatchEventFields {
	type: "match.reminder-due";
}
