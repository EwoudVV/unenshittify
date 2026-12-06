import { PrismaClient } from '@prisma/client';
import { readFile } from 'node:fs/promises';
import {
	bulkUpsertSlackEmojis,
	normalizeSlackEmojiCatalog
} from '../src/lib/server/emojiCatalog.ts';

const CACHET_EMOJIS_URL = 'https://cachet.dunkirk.sh/emojis';

async function loadInputJson(argPath: string | undefined): Promise<unknown> {
	if (argPath) {
		const raw = await readFile(argPath, 'utf8');
		return JSON.parse(raw);
	}
	const res = await fetch(CACHET_EMOJIS_URL, {
		signal: AbortSignal.timeout(30_000)
	});
	if (!res.ok) {
		throw new Error(`Failed to fetch ${CACHET_EMOJIS_URL}: ${res.status} ${res.statusText}`);
	}
	return res.json();
}

async function main() {
	if (!process.env.DATABASE_URL) {
		console.error('DATABASE_URL is required to sync slack_emojis into PostgreSQL.');
		process.exit(1);
	}

	const inputPath = process.argv[2];
	const t0 = performance.now();
	console.log(
		inputPath
			? `Loading Slack emojis from ${inputPath}...`
			: `Fetching Slack emojis from ${CACHET_EMOJIS_URL}...`
	);

	const raw = await loadInputJson(inputPath);
	const normalized = normalizeSlackEmojiCatalog(raw);
	console.log(`Normalized ${normalized.length} unique Slack emojis.`);

	const prisma = new PrismaClient();
	try {
		const synced = await bulkUpsertSlackEmojis(prisma, normalized);
		const elapsed = Math.round(performance.now() - t0);
		console.log(`Synced ${synced} rows into slack_emojis in ${elapsed}ms.`);
	} finally {
		await prisma.$disconnect();
	}
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
