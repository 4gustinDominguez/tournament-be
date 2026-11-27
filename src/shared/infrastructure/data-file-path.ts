import path from "path";

export function getDataFilePath(fileName: string): string {
	const dataDirectory = process.env.DATA_DIR ?? "data";

	return path.resolve(process.cwd(), dataDirectory, fileName);
}
