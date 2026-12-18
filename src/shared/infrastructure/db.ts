import { Pool } from "pg";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  plan TEXT NOT NULL,
  owned_tournaments TEXT[] NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS tournaments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE,
  start_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ,
  location TEXT,
  team_ids TEXT[] NOT NULL DEFAULT '{}',
  owner_id TEXT
);

CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  player_ids TEXT[] NOT NULL DEFAULT '{}',
  logo TEXT,
  tournaments TEXT[] NOT NULL DEFAULT '{}',
  place_id TEXT,
  coach TEXT,
  crest_url TEXT,
  kit_color TEXT,
  kit_pattern TEXT,
  kit_colors TEXT[] NOT NULL DEFAULT '{}',
  formation JSONB
);

CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  nickname TEXT,
  tournaments TEXT[] NOT NULL DEFAULT '{}',
  position TEXT,
  height INTEGER,
  weight INTEGER,
  photo_url TEXT,
  social_media JSONB,
  statistics JSONB
);

CREATE TABLE IF NOT EXISTS rounds (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  tournament_id TEXT NOT NULL,
  start_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS places (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  tournament_id TEXT NOT NULL,
  location TEXT,
  capacity INTEGER,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION
);

CREATE TABLE IF NOT EXISTS referees (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  tournament_ids TEXT[] NOT NULL DEFAULT '{}',
  user_id TEXT,
  photo_url TEXT
);

ALTER TABLE referees ADD COLUMN IF NOT EXISTS photo_url TEXT;

ALTER TABLE players ADD COLUMN IF NOT EXISTS dorsal INTEGER;
ALTER TABLE players ADD COLUMN IF NOT EXISTS user_id TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS full_registered BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE teams ADD COLUMN IF NOT EXISTS public_registration BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE tournaments ADD COLUMN IF NOT EXISTS match_duration_minutes INTEGER;

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL,
  round_id TEXT NOT NULL,
  team_a_id TEXT NOT NULL,
  team_b_id TEXT NOT NULL,
  referee_id TEXT,
  score_a INTEGER,
  score_b INTEGER,
  status TEXT NOT NULL DEFAULT 'scheduled',
  date TIMESTAMPTZ,
  place_id TEXT,
  incidents JSONB NOT NULL DEFAULT '[]',
  notes TEXT
);

ALTER TABLE matches ADD COLUMN IF NOT EXISTS present_player_ids JSONB NOT NULL DEFAULT '[]';
ALTER TABLE matches ADD COLUMN IF NOT EXISTS timer_elapsed_seconds INTEGER NOT NULL DEFAULT 0;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS timer_running BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS timer_started_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS notification_events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  aggregate_id TEXT NOT NULL,
  tournament_id TEXT,
  recipient_user_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS notification_events_once
  ON notification_events (type, aggregate_id, recipient_user_id);

CREATE INDEX IF NOT EXISTS notification_events_recipient_created
  ON notification_events (recipient_user_id, created_at);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  endpoint TEXT UNIQUE NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'es',
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS push_subscriptions_user_id ON push_subscriptions (user_id);
`;

let pool: Pool | null = null;

function resolveSsl(connectionString: string): { rejectUnauthorized: false } | undefined {
	if (process.env.DB_SSL === "true") {
		return { rejectUnauthorized: false };
	}
	try {
		const hostname = new URL(connectionString).hostname;
		if (hostname.includes("supabase")) {
			return { rejectUnauthorized: false };
		}
	} catch {
		// Malformed URL: ignore it and connect without SSL
	}

	return undefined;
}

export function getPool(): Pool {
	if (!pool) {
		const connectionString = process.env.DATABASE_URL;
		if (!connectionString) {
			throw new Error("DATABASE_URL is required when using Postgres storage");
		}
		pool = new Pool({ connectionString, max: 10, ssl: resolveSsl(connectionString) });
	}

	return pool;
}

export async function initDatabase(p: Pool = getPool()): Promise<void> {
	await p.query(SCHEMA_SQL);
	await runMigrations(p);
}

async function runMigrations(p: Pool): Promise<void> {
	await p.query(`
		ALTER TABLE teams
		ADD COLUMN IF NOT EXISTS kit_pattern TEXT,
		ADD COLUMN IF NOT EXISTS kit_colors TEXT[] NOT NULL DEFAULT '{}',
		ADD COLUMN IF NOT EXISTS formation JSONB;
	`);
	await p.query(`
		ALTER TABLE tournaments ADD COLUMN IF NOT EXISTS slug TEXT;
	`);
	await p.query(`
		DO $$
		BEGIN
			IF NOT EXISTS (
				SELECT 1 FROM pg_constraint WHERE conname = 'tournaments_slug_key'
			) THEN
				ALTER TABLE tournaments ADD CONSTRAINT tournaments_slug_key UNIQUE (slug);
			END IF;
		END
		$$;
	`);
	await p.query(`
		DO $$
		BEGIN
			IF NOT EXISTS (
				SELECT 1 FROM information_schema.columns WHERE table_name = 'places' AND column_name = 'latitude'
			) THEN
				ALTER TABLE places ADD COLUMN latitude DOUBLE PRECISION;
			END IF;
			IF NOT EXISTS (
				SELECT 1 FROM information_schema.columns WHERE table_name = 'places' AND column_name = 'longitude'
			) THEN
				ALTER TABLE places ADD COLUMN longitude DOUBLE PRECISION;
			END IF;
		END
		$$;
	`);
	await p.query(`
		ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token TEXT;
		ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token_expiry BIGINT;
		ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_token TEXT;
		ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT false;
	`);
}
