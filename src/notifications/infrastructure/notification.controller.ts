import { Request, Response } from "express";
import { z, ZodError } from "zod";

import { NotificationUseCases } from "../application/notification.use-cases";

interface AuthUser {
	id: string;
	email: string;
	role: string;
}

interface AuthRequest extends Request {
	user?: AuthUser;
}

const subscriptionSchema = z.object({
	endpoint: z.string().url(),
	keys: z.object({
		p256dh: z.string().min(1),
		auth: z.string().min(1),
	}),
	locale: z.enum(["es", "en"]).optional(),
});

const unsubscribeSchema = z.object({
	endpoint: z.string().url(),
});

export class NotificationController {
	constructor(private readonly notificationUseCases: NotificationUseCases) {}

	getConfig(_req: Request, res: Response): void {
		res.json(this.notificationUseCases.getPublicConfig());
	}

	async subscribe(req: Request, res: Response): Promise<void> {
		try {
			const user = (req as AuthRequest).user;
			if (!user) {
				res.status(401).json({ message: "Unauthorized" });

				return;
			}

			const parsed = subscriptionSchema.parse(req.body);
			await this.notificationUseCases.subscribe(user.id, {
				endpoint: parsed.endpoint,
				p256dh: parsed.keys.p256dh,
				auth: parsed.keys.auth,
				locale: parsed.locale,
				userAgent: req.headers["user-agent"],
			});
			res.status(201).json({ ok: true });
		} catch (error: unknown) {
			if (error instanceof ZodError) {
				res.status(400).json({ message: "Validation error", errors: error });
			} else {
				res.status(500).json({ message: "Error saving push subscription" });
			}
		}
	}

	async unsubscribe(req: Request, res: Response): Promise<void> {
		try {
			const user = (req as AuthRequest).user;
			if (!user) {
				res.status(401).json({ message: "Unauthorized" });

				return;
			}

			const parsed = unsubscribeSchema.parse(req.body);
			await this.notificationUseCases.unsubscribe(user.id, parsed.endpoint);
			res.status(204).send();
		} catch (error: unknown) {
			if (error instanceof ZodError) {
				res.status(400).json({ message: "Validation error", errors: error });
			} else {
				res.status(500).json({ message: "Error deleting push subscription" });
			}
		}
	}

	async listEvents(req: Request, res: Response): Promise<void> {
		try {
			const user = (req as AuthRequest).user;
			if (!user) {
				res.status(401).json({ message: "Unauthorized" });

				return;
			}

			const after = typeof req.query.after === "string" ? req.query.after : undefined;
			if (after && Number.isNaN(Date.parse(after))) {
				res.status(400).json({ message: "Invalid after cursor" });

				return;
			}

			const limitParam = Number(req.query.limit);
			const limit = Number.isFinite(limitParam)
				? Math.min(Math.max(Math.trunc(limitParam), 1), 100)
				: 50;
			const events = await this.notificationUseCases.listEvents(user.id, after, limit);
			res.json(events);
		} catch (_error) {
			res.status(500).json({ message: "Error fetching notifications" });
		}
	}
}
