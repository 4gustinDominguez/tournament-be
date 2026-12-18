import { NotificationEvent, PushSubscriptionRecord } from "../domain/notification";
import { NotificationRepository } from "../domain/notification.repository";

export class InMemoryNotificationRepository implements NotificationRepository {
	events: NotificationEvent[] = [];
	subscriptions: PushSubscriptionRecord[] = [];

	async saveEventOnce(event: NotificationEvent): Promise<boolean> {
		const exists = this.events.some(
			(item) =>
				item.type === event.type &&
				item.aggregateId === event.aggregateId &&
				item.recipientUserId === event.recipientUserId,
		);
		if (exists) {
			return false;
		}

		this.events.push(event);

		return true;
	}

	async listEventsByRecipient(
		userId: string,
		after?: string,
		limit = 50,
	): Promise<NotificationEvent[]> {
		return this.events
			.filter((event) => event.recipientUserId === userId)
			.filter((event) => !after || event.createdAt > after)
			.slice(0, limit);
	}

	async upsertSubscription(subscription: PushSubscriptionRecord): Promise<void> {
		this.subscriptions = this.subscriptions.filter(
			(item) => item.endpoint !== subscription.endpoint,
		);
		this.subscriptions.push(subscription);
	}

	async deleteSubscription(userId: string, endpoint: string): Promise<void> {
		this.subscriptions = this.subscriptions.filter(
			(item) => !(item.userId === userId && item.endpoint === endpoint),
		);
	}

	async deleteSubscriptionByEndpoint(endpoint: string): Promise<void> {
		this.subscriptions = this.subscriptions.filter((item) => item.endpoint !== endpoint);
	}

	async findSubscriptionsByUserId(userId: string): Promise<PushSubscriptionRecord[]> {
		return this.subscriptions.filter((item) => item.userId === userId);
	}
}
