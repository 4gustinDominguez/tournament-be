import { v4 as uuid } from "uuid";

import {
	CreateNotificationEventInput,
	CreatePushSubscriptionInput,
	NotificationEvent,
	PushNotificationPayload,
	PushSubscriptionRecord,
} from "../domain/notification";
import { NotificationRepository } from "../domain/notification.repository";
import { PushNotificationSender } from "../domain/push-notification.sender";

function normalizeLocale(locale?: string): "es" | "en" {
	return locale === "en" ? "en" : "es";
}

function formatDate(value: string, locale: "es" | "en"): string {
	return new Date(value).toLocaleString(locale === "en" ? "en-GB" : "es-ES", {
		weekday: "short",
		day: "numeric",
		month: "short",
		hour: "2-digit",
		minute: "2-digit",
	});
}

function formatPushNotification(
	event: NotificationEvent,
	locale: "es" | "en",
): PushNotificationPayload {
	const isEnglish = locale === "en";
	const matchLabel = `${event.payload.teamAName} vs ${event.payload.teamBName}`;
	const title =
		event.type === "match.reminder"
			? isEnglish
				? "Match today"
				: "Partido hoy"
			: isEnglish
				? "New match assigned"
				: "Nuevo partido asignado";

	return {
		title,
		body: `${matchLabel} · ${formatDate(event.payload.date, locale)}`,
		url: `/manage/referee/match/${event.aggregateId}`,
		tag: `${event.type}-${event.aggregateId}`,
		eventId: event.id,
	};
}

export class NotificationUseCases {
	constructor(
		private readonly notificationRepository: NotificationRepository,
		private readonly pushSender?: PushNotificationSender,
		private readonly vapidPublicKey?: string,
	) {}

	getPublicConfig(): { enabled: boolean; publicKey?: string } {
		if (!this.pushSender || !this.vapidPublicKey) {
			return { enabled: false };
		}

		return { enabled: true, publicKey: this.vapidPublicKey };
	}

	async subscribe(userId: string, input: CreatePushSubscriptionInput): Promise<void> {
		const now = new Date().toISOString();
		const record: PushSubscriptionRecord = {
			id: uuid(),
			userId,
			endpoint: input.endpoint,
			p256dh: input.p256dh,
			auth: input.auth,
			locale: normalizeLocale(input.locale),
			userAgent: input.userAgent,
			createdAt: now,
			updatedAt: now,
		};

		await this.notificationRepository.upsertSubscription(record);
	}

	async unsubscribe(userId: string, endpoint: string): Promise<void> {
		await this.notificationRepository.deleteSubscription(userId, endpoint);
	}

	async listEvents(userId: string, after?: string, limit?: number): Promise<NotificationEvent[]> {
		return this.notificationRepository.listEventsByRecipient(userId, after, limit);
	}

	async publish(input: CreateNotificationEventInput): Promise<boolean> {
		const event: NotificationEvent = {
			id: uuid(),
			type: input.type,
			aggregateId: input.aggregateId,
			tournamentId: input.tournamentId,
			recipientUserId: input.recipientUserId,
			payload: input.payload,
			createdAt: new Date().toISOString(),
		};

		const isNew = await this.notificationRepository.saveEventOnce(event);
		if (!isNew || !this.pushSender) {
			return isNew;
		}

		try {
			const subscriptions = await this.notificationRepository.findSubscriptionsByUserId(
				event.recipientUserId,
			);

			await Promise.allSettled(
				subscriptions.map(async (subscription) => {
					const result = await this.pushSender?.send(
						subscription,
						formatPushNotification(event, subscription.locale),
					);

					if (result === "expired") {
						await this.notificationRepository.deleteSubscriptionByEndpoint(subscription.endpoint);
					}
				}),
			);
		} catch (error) {
			console.error("[notifications] Failed to dispatch push notifications:", error);
		}

		return isNew;
	}
}
