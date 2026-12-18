import { PushNotificationPayload, PushSubscriptionRecord } from "./notification";

export type PushDeliveryResult = "sent" | "expired" | "failed";

export interface PushNotificationSender {
	send(
		subscription: PushSubscriptionRecord,
		notification: PushNotificationPayload,
	): Promise<PushDeliveryResult>;
}
