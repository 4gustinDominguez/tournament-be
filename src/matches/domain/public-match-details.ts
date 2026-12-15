import { MatchResult } from "./match";

export interface PublicMatchDetails {
	id: string;
	tournamentId: string;
	roundName?: string;
	date: Date;
	status: "scheduled" | "live" | "completed";
	result: MatchResult | null;
	homeTeam: {
		id: string;
		name: string;
		crestUrl?: string;
		kitColor?: string;
	};
	awayTeam: {
		id: string;
		name: string;
		crestUrl?: string;
		kitColor?: string;
	};
	timerElapsedSeconds: number;
	timerRunning: boolean;
	incidents: Array<{
		type: "GOAL" | "YELLOW_CARD" | "RED_CARD" | "SUBSTITUTION";
		minute: number;
		team: "home" | "away";
		playerName?: string;
	}>;
}
