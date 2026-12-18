import * as webpush from "web-push";

import { PushNotificationPayload, PushSubscriptionRecord } from "../domain/notification";
import { PushDeliveryResult, PushNotificationSender } from "../domain/push-notification.sender";

export interface WebPushSenderConfig {
	subject: string;
	publicKey: string;
	privateKey: string;
}

export class WebPushSender implements PushNotificationSender {
	constructor(config: WebPushSenderConfig) {
		webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey);
	}

	async send(
		subscription: PushSubscriptionRecord,
		notification: PushNotificationPayload,
	): Promise<PushDeliveryResult> {
		try {
			await webpush.sendNotification(
				{
					endpoint: subscription.endpoint,
					keys: {
						p256dh: subscription.p256dh,
						auth: subscription.auth,
					},
				},
				JSON.stringify(notification),
				{ TTL: 12 * 60 * 60 },
			);

			return "sent";
		} catch (error: unknown) {
			const statusCode = (error as { statusCode?: number }).statusCode;

			if (statusCode === 404 || statusCode === 410) {
				return "expired";
			}

			console.error("[notifications] Push delivery failed:", statusCode ?? error);

			return "failed";
		}
	}
}
