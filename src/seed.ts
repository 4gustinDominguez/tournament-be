import fs from "fs";
import path from "path";

import { getPool, initDatabase } from "./shared/infrastructure/db";
import { createPostgresRepositories } from "./shared/infrastructure/repository.factory";

interface TableState {
	table: string;
	file: string;
	seed: (items: any[]) => Promise<void>;
}

function shiftDemoDates(items: Record<string, unknown>[]): Record<string, unknown>[] {
	const referenceDate = Date.UTC(2026, 11, 15);
	const offset = Date.now() - referenceDate;

	return items.map((item) => {
		const shifted = { ...item };
		for (const field of ["date", "startDate", "endDate"]) {
			if (typeof shifted[field] === "string") {
				shifted[field] = new Date(Date.parse(shifted[field]) + offset).toISOString();
			}
		}

		return shifted;
	});
}

async function main(): Promise<void> {
	if (!process.env.DATABASE_URL) {
		console.error("DATABASE_URL is required to run the seed.");
		process.exit(1);
	}

	const pool = getPool();
	await initDatabase(pool);
	const repos = createPostgresRepositories(pool);
	const requireEmpty = process.env.SEED_REQUIRE_EMPTY === "true";
	const appendOnly = process.env.SEED_APPEND_ONLY === "true";
	if (requireEmpty && appendOnly) {
		throw new Error("SEED_REQUIRE_EMPTY and SEED_APPEND_ONLY cannot be used together.");
	}

	const dataDir = process.env.DATA_DIR ?? path.join(process.cwd(), "data");

	const tables: TableState[] = [
		{
			table: "users",
			file: "users.json",
			seed: async (items) => {
				await Promise.all(items.map((i) => repos.user.save(i)));
			},
		},
		{
			table: "tournaments",
			file: "tournaments.json",
			seed: async (items) => {
				await Promise.all(items.map((i) => repos.tournament.save(i)));
			},
		},
		{
			table: "teams",
			file: "teams.json",
			seed: async (items) => {
				await Promise.all(items.map((i) => repos.team.save(i)));
			},
		},
		{
			table: "players",
			file: "players.json",
			seed: async (items) => {
				await Promise.all(items.map((i) => repos.player.save(i)));
			},
		},
		{
			table: "rounds",
			file: "rounds.json",
			seed: async (items) => {
				await Promise.all(items.map((i) => repos.round.createRound(i)));
			},
		},
		{
			table: "places",
			file: "places.json",
			seed: async (items) => {
				await Promise.all(items.map((i) => repos.place.save(i)));
			},
		},
		{
			table: "referees",
			file: "referees.json",
			seed: async (items) => {
				await Promise.all(items.map((i) => repos.referee.save(i)));
			},
		},
		{
			table: "matches",
			file: "matches.json",
			seed: async (items) => {
				await Promise.all(items.map((i) => repos.match.createMatch(i)));
			},
		},
	];

	if (appendOnly) {
		for (const { table, file } of tables) {
			const filePath = path.join(dataDir, file);
			if (!fs.existsSync(filePath)) {
				continue;
			}

			const items = JSON.parse(fs.readFileSync(filePath, "utf-8"));
			if (!Array.isArray(items)) {
				throw new Error(`[seed] Expected an array in ${filePath}`);
			}
			const ids = items.map((item) => item.id);
			if (ids.some((id) => typeof id !== "string")) {
				throw new Error(`[seed] Every appended record in ${filePath} must have an id.`);
			}

			const { rows: idRows } = await pool.query(`SELECT id FROM ${table} WHERE id = ANY($1)`, [
				ids,
			]);
			if (idRows.length > 0) {
				throw new Error(
					`[seed] Refusing to append ${table}: IDs already exist (${idRows.map((row) => row.id).join(", ")}).`,
				);
			}

			if (table === "users" && items.length > 0) {
				const emails = items.map((item) => item.email);
				const { rows: emailRows } = await pool.query(
					"SELECT email FROM users WHERE email = ANY($1)",
					[emails],
				);
				if (emailRows.length > 0) {
					throw new Error(
						`[seed] Refusing to append users: emails already exist (${emailRows.map((row) => row.email).join(", ")}).`,
					);
				}
			}

			if (table === "tournaments" && items.length > 0) {
				const slugs = items.map((item) => item.slug).filter(Boolean);
				const { rows: slugRows } = await pool.query(
					"SELECT slug FROM tournaments WHERE slug = ANY($1)",
					[slugs],
				);
				if (slugRows.length > 0) {
					throw new Error(
						`[seed] Refusing to append tournaments: slugs already exist (${slugRows.map((row) => row.slug).join(", ")}).`,
					);
				}
			}
		}
	}

	if (requireEmpty) {
		const populatedTables: string[] = [];
		for (const { table } of tables) {
			const { rows } = await pool.query(`SELECT count(*)::int AS count FROM ${table}`);
			if (rows[0].count > 0) {
				populatedTables.push(`${table} (${rows[0].count})`);
			}
		}

		if (populatedTables.length > 0) {
			throw new Error(
				`Refusing to seed into a non-empty database: ${populatedTables.join(", ")}. ` +
					"Use the explicit local demo reset command if you intend to replace its data.",
			);
		}
	}

	for (const t of tables) {
		const filePath = path.join(dataDir, t.file);
		if (!fs.existsSync(filePath)) {
			console.log(`[seed] Skipping ${t.table}: ${t.file} not found`);
			continue;
		}

		const { rows } = await pool.query(`SELECT count(*)::int AS count FROM ${t.table}`);
		if (rows[0].count > 0 && !appendOnly) {
			console.log(`[seed] Skipping ${t.table}: already has ${rows[0].count} rows`);
			continue;
		}

		let items = JSON.parse(fs.readFileSync(filePath, "utf-8"));
		if (!Array.isArray(items) || items.length === 0) {
			console.log(`[seed] Skipping ${t.table}: empty`);
			continue;
		}

		if (process.env.SEED_SHIFT_DEMO_DATES === "true") {
			items = shiftDemoDates(items);
		}

		await t.seed(items);
		console.log(`[seed] Seeded ${t.table}: ${items.length} rows`);
	}

	await pool.end();
	console.log("[seed] Done.");
}

main().catch((err) => {
	console.error("[seed] Failed:", err);
	process.exit(1);
});
