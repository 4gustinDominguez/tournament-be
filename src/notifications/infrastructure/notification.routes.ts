import { Router } from "express";

import { isAuthenticated } from "../../auth/infrastructure/auth.middleware";
import { appEventBus } from "../../shared/events/app-event-bus";
import { repositories, usingPostgres } from "../../shared/infrastructure/repository.factory";
import { teamUseCases } from "../../teams/infrastructure/team.routes";
import { NotificationUseCases } from "../application/notification.use-cases";
import { NotificationController } from "./notification.controller";
import { registerNotificationSubscribers } from "./notification.subscribers";
import { WebPushSender } from "./web-push.sender";

function createNotificationUseCases(): NotificationUseCases {
	const repository = repositories.notification;

	if (!usingPostgres) {
		return new NotificationUseCases(repository);
	}

	const publicKey = process.env.VAPID_PUBLIC_KEY;
	const privateKey = process.env.VAPID_PRIVATE_KEY;
	if (!publicKey || !privateKey) {
		return new NotificationUseCases(repository);
	}

	const subject = process.env.VAPID_SUBJECT ?? "mailto:notifications@gtm.local";
	const sender = new WebPushSender({ subject, publicKey, privateKey });

	return new NotificationUseCases(repository, sender, publicKey);
}

export const notificationUseCases = createNotificationUseCases();

registerNotificationSubscribers(appEventBus, notificationUseCases, {
	refereeRepository: repositories.referee,
	teamUseCases,
});

const notificationController = new NotificationController(notificationUseCases);
const router = Router();

router.get("/notifications/config", notificationController.getConfig.bind(notificationController));
router.get(
	"/notifications",
	isAuthenticated,
	notificationController.listEvents.bind(notificationController),
);
router.post(
	"/notifications/subscriptions",
	isAuthenticated,
	notificationController.subscribe.bind(notificationController),
);
router.delete(
	"/notifications/subscriptions",
	isAuthenticated,
	notificationController.unsubscribe.bind(notificationController),
);

export default router;
