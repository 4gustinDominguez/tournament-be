import { NotificationEvent, PushSubscriptionRecord } from "../domain/notification";
import { NotificationRepository } from "../domain/notification.repository";

export class LoggingNotificationRepository implements NotificationRepository {
	async saveEventOnce(event: NotificationEvent): Promise<boolean> {
		// Local JSON mode has no push channel; the log is the visible delivery record.
		// eslint-disable-next-line no-console
		console.log(
			`[notifications] local event ${event.type}`,
			JSON.stringify({
				id: event.id,
				aggregateId: event.aggregateId,
				recipientUserId: event.recipientUserId,
				payload: event.payload,
				createdAt: event.createdAt,
			}),
		);

		return true;
	}

	async listEventsByRecipient(): Promise<NotificationEvent[]> {
		return [];
	}

	async upsertSubscription(_subscription: PushSubscriptionRecord): Promise<void> {
		// Local JSON mode does not persist push subscriptions.
	}

	async deleteSubscription(): Promise<void> {
		// Local JSON mode does not persist push subscriptions.
	}

	async deleteSubscriptionByEndpoint(): Promise<void> {
		// Local JSON mode does not persist push subscriptions.
	}

	async findSubscriptionsByUserId(): Promise<PushSubscriptionRecord[]> {
		return [];
	}
}
