import { Pool } from "pg";

import {
	MatchNotificationPayload,
	NotificationEvent,
	NotificationEventType,
	PushSubscriptionRecord,
} from "../domain/notification";
import { NotificationRepository } from "../domain/notification.repository";

interface NotificationEventRow {
	id: string;
	type: NotificationEventType;
	aggregate_id: string;
	tournament_id: string | null;
	recipient_user_id: string;
	payload: MatchNotificationPayload;
	created_at: Date | string;
}

interface PushSubscriptionRow {
	id: string;
	user_id: string;
	endpoint: string;
	p256dh: string;
	auth: string;
	locale: "es" | "en";
	user_agent: string | null;
	created_at: Date | string;
	updated_at: Date | string;
}

function toEvent(row: NotificationEventRow): NotificationEvent {
	return {
		id: row.id,
		type: row.type,
		aggregateId: row.aggregate_id,
		tournamentId: row.tournament_id ?? undefined,
		recipientUserId: row.recipient_user_id,
		payload: row.payload,
		createdAt: new Date(row.created_at).toISOString(),
	};
}

function toSubscription(row: PushSubscriptionRow): PushSubscriptionRecord {
	return {
		id: row.id,
		userId: row.user_id,
		endpoint: row.endpoint,
		p256dh: row.p256dh,
		auth: row.auth,
		locale: row.locale,
		userAgent: row.user_agent ?? undefined,
		createdAt: new Date(row.created_at).toISOString(),
		updatedAt: new Date(row.updated_at).toISOString(),
	};
}

export class PostgresNotificationRepository implements NotificationRepository {
	constructor(private readonly pool: Pool) {}

	async saveEventOnce(event: NotificationEvent): Promise<boolean> {
		const result = await this.pool.query(
			`INSERT INTO notification_events
				(id, type, aggregate_id, tournament_id, recipient_user_id, payload, created_at)
				VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
				ON CONFLICT (type, aggregate_id, recipient_user_id) DO NOTHING`,
			[
				event.id,
				event.type,
				event.aggregateId,
				event.tournamentId ?? null,
				event.recipientUserId,
				JSON.stringify(event.payload),
				event.createdAt,
			],
		);

		return (result.rowCount ?? 0) > 0;
	}

	async listEventsByRecipient(
		userId: string,
		after?: string,
		limit = 50,
	): Promise<NotificationEvent[]> {
		const { rows } = after
			? await this.pool.query(
					`SELECT * FROM notification_events
					WHERE recipient_user_id = $1 AND created_at > $3::timestamptz
					ORDER BY created_at ASC
					LIMIT $2`,
					[userId, limit, after],
				)
			: await this.pool.query(
					`SELECT * FROM notification_events
					WHERE recipient_user_id = $1
					ORDER BY created_at ASC
					LIMIT $2`,
					[userId, limit],
				);

		return (rows as NotificationEventRow[]).map(toEvent);
	}

	async upsertSubscription(subscription: PushSubscriptionRecord): Promise<void> {
		await this.pool.query(
			`INSERT INTO push_subscriptions
				(id, user_id, endpoint, p256dh, auth, locale, user_agent, created_at, updated_at)
				VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
				ON CONFLICT (endpoint) DO UPDATE SET
					user_id = EXCLUDED.user_id,
					p256dh = EXCLUDED.p256dh,
					auth = EXCLUDED.auth,
					locale = EXCLUDED.locale,
					user_agent = EXCLUDED.user_agent,
					updated_at = EXCLUDED.updated_at`,
			[
				subscription.id,
				subscription.userId,
				subscription.endpoint,
				subscription.p256dh,
				subscription.auth,
				subscription.locale,
				subscription.userAgent ?? null,
				subscription.createdAt,
				subscription.updatedAt,
			],
		);
	}

	async deleteSubscription(userId: string, endpoint: string): Promise<void> {
		await this.pool.query("DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2", [
			userId,
			endpoint,
		]);
	}

	async deleteSubscriptionByEndpoint(endpoint: string): Promise<void> {
		await this.pool.query("DELETE FROM push_subscriptions WHERE endpoint = $1", [endpoint]);
	}

	async findSubscriptionsByUserId(userId: string): Promise<PushSubscriptionRecord[]> {
		const { rows } = await this.pool.query("SELECT * FROM push_subscriptions WHERE user_id = $1", [
			userId,
		]);

		return (rows as PushSubscriptionRow[]).map(toSubscription);
	}
}
