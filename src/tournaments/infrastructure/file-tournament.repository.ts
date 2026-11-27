import fs from "fs/promises";
import path from "path";

import { getDataFilePath } from "../../shared/infrastructure/data-file-path";
import { Tournament } from "../domain/tournament";
import { TournamentRepository } from "../domain/tournament.repository";

const TOURNAMENTS_FILE_PATH = getDataFilePath("tournaments.json");

export class FileTournamentRepository implements TournamentRepository {
	private async ensureDataDir(): Promise<void> {
		await fs.mkdir(path.dirname(TOURNAMENTS_FILE_PATH), { recursive: true });
	}

	async getAll(): Promise<Tournament[]> {
		try {
			const data = await fs.readFile(TOURNAMENTS_FILE_PATH, "utf-8");

			return JSON.parse(data) as Tournament[];
		} catch (error: any) {
			// If the file doesn't exist, return an empty array
			if (error && error?.code === "ENOENT") {
				return [];
			}
			throw error;
		}
	}

	async getTournamentsByOwner(ownerId: string): Promise<Tournament[]> {
		const tournaments = await this.getAll();

		return tournaments.filter((t) => t.ownerId === ownerId);
	}

	async save(tournament: Tournament): Promise<void> {
		const tournaments = await this.getAll();
		const index = tournaments.findIndex((t) => t.id === tournament.id);
		if (index === -1) {
			tournaments.push(tournament);
		} else {
			tournaments[index] = tournament;
		}
		await this.ensureDataDir();
		await fs.writeFile(TOURNAMENTS_FILE_PATH, JSON.stringify(tournaments, null, 2));
	}

	async findById(id: string): Promise<Tournament | null> {
		const tournaments = await this.getAll();
		const tournament = tournaments.find((t) => t.id === id);

		return tournament ?? null;
	}

	async findBySlug(slug: string): Promise<Tournament | null> {
		const tournaments = await this.getAll();
		const tournament = tournaments.find((t) => t.slug === slug);

		return tournament ?? null;
	}

	async update(tournament: Tournament): Promise<void> {
		const tournaments = await this.getAll();
		const index = tournaments.findIndex((t) => t.id === tournament.id);
		if (index !== -1) {
			tournaments[index] = tournament;
			await this.ensureDataDir();
			await fs.writeFile(TOURNAMENTS_FILE_PATH, JSON.stringify(tournaments, null, 2));
		}
	}

	async delete(id: string): Promise<void> {
		const tournaments = await this.getAll();
		const filteredTournaments = tournaments.filter((t) => t.id !== id);
		await this.ensureDataDir();
		await fs.writeFile(TOURNAMENTS_FILE_PATH, JSON.stringify(filteredTournaments, null, 2));
	}
}
