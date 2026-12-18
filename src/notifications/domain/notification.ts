export type NotificationEventType = "match.assigned" | "match.reminder";

export interface MatchNotificationPayload {
	teamAName: string;
	teamBName: string;
	date: string;
}

export interface NotificationEvent {
	id: string;
	type: NotificationEventType;
	aggregateId: string;
	tournamentId?: string;
	recipientUserId: string;
	payload: MatchNotificationPayload;
	createdAt: string;
}

export interface CreateNotificationEventInput {
	type: NotificationEventType;
	aggregateId: string;
	tournamentId?: string;
	recipientUserId: string;
	payload: MatchNotificationPayload;
}

export interface PushSubscriptionRecord {
	id: string;
	userId: string;
	endpoint: string;
	p256dh: string;
	auth: string;
	locale: "es" | "en";
	userAgent?: string;
	createdAt: string;
	updatedAt: string;
}

export interface CreatePushSubscriptionInput {
	endpoint: string;
	p256dh: string;
	auth: string;
	locale?: string;
	userAgent?: string;
}

export interface PushNotificationPayload {
	title: string;
	body: string;
	url: string;
	tag: string;
	eventId: string;
}
