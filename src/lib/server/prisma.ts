import { PrismaClient } from '@prisma/client';
import { DATABASE_URL, INITIAL_STAFF_IDS } from '$app/env/private';

const globalForPrisma = globalThis as typeof globalThis & {
	prisma?: PrismaClient;
	seededStaff?: boolean;
};

export function getPrisma(): PrismaClient {
	if (!globalForPrisma.prisma) {
		const url = DATABASE_URL ?? process.env.DATABASE_URL;
		if (!url) {
			throw new Error('DATABASE_URL is not configured');
		}
		globalForPrisma.prisma = new PrismaClient({
			datasources: { db: { url } }
		});
	}
	return globalForPrisma.prisma;
}

/** closes the database connection, for when the site shuts down */
export async function disconnectPrisma(): Promise<void> {
	const prisma = globalForPrisma.prisma;
	globalForPrisma.prisma = undefined;
	await prisma?.$disconnect();
}

export function parseInitialStaffIds(raw = INITIAL_STAFF_IDS): string[] {
	if (!raw) return [];
	return raw
		.split(',')
		.map((id) => id.trim())
		.filter(Boolean);
}

/**
 * Seeds INITIAL_STAFF_IDS into `team_members` once per process start
 * without overwriting roles that were later edited via the backend API.
 */
export async function seedInitialTeamMembers(): Promise<void> {
	if (globalForPrisma.seededStaff) return;
	const ids = parseInitialStaffIds();
	if (ids.length === 0) {
		globalForPrisma.seededStaff = true;
		return;
	}

	const prisma = getPrisma();
	await prisma.teamMember.createMany({
		data: ids.map((slackUserId) => ({
			slackUserId,
			// support only: admin is for whoever runs the program, and they set it at /admin/team
			roles: ['support']
		})),
		skipDuplicates: true
	});
	globalForPrisma.seededStaff = true;
}
