import { NotificationEvent, PushSubscriptionRecord } from "./notification";

export interface NotificationRepository {
	saveEventOnce(event: NotificationEvent): Promise<boolean>;
	listEventsByRecipient(
		userId: string,
		after?: string,
		limit?: number,
	): Promise<NotificationEvent[]>;
	upsertSubscription(subscription: PushSubscriptionRecord): Promise<void>;
	deleteSubscription(userId: string, endpoint: string): Promise<void>;
	deleteSubscriptionByEndpoint(endpoint: string): Promise<void>;
	findSubscriptionsByUserId(userId: string): Promise<PushSubscriptionRecord[]>;
}
