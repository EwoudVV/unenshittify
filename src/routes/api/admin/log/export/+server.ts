import { requireStaff } from '#lib/server/access.ts';
import { buildAuditWhere, parseAuditFilters } from '#lib/server/adminLog.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import type { RequestHandler } from './$types';

const EXPORT_LIMIT = 5000;

function csvCell(val: unknown): string {
	const raw = val === null || val === undefined ? '' : String(val);
	const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
	if (/[",\n\r]/.test(safe)) {
		return `"${safe.replaceAll('"', '""')}"`;
	}
	return safe;
}

export const GET: RequestHandler = async ({ locals, url }) => {
	await requireStaff(locals, 'log');
	const filters = parseAuditFilters(url.searchParams);
	const format = url.searchParams.get('format') === 'csv' ? 'csv' : 'json';
	const prisma = getPrisma();

	let roleSlackIds: string[] | null = null;
	if (filters.role !== 'all') {
		const holders = await prisma.teamMember.findMany({
			where: { roles: { has: filters.role } },
			select: { slackUserId: true }
		});
		roleSlackIds = holders.map((h) => h.slackUserId);
	}

	const where = buildAuditWhere(filters, null, roleSlackIds);

	const rows = await prisma.auditEvent.findMany({
		where,
		orderBy: { id: 'desc' },
		take: EXPORT_LIMIT,
		select: {
			id: true,
			createdAt: true,
			actorType: true,
			actorId: true,
			action: true,
			targetType: true,
			targetId: true,
			projectId: true,
			details: true
		}
	});

	const stamp = new Date().toISOString().slice(0, 10);

	if (format === 'csv') {
		const header = [
			'id',
			'created_at_utc',
			'actor_type',
			'actor_id',
			'action',
			'target_type',
			'target_id',
			'project_id',
			'details'
		].join(',');
		const lines = rows.map((r) =>
			[
				r.id,
				r.createdAt.toISOString(),
				r.actorType,
				r.actorId,
				r.action,
				r.targetType,
				r.targetId,
				r.projectId ?? '',
				JSON.stringify(r.details ?? {})
			]
				.map(csvCell)
				.join(',')
		);
		return new Response([header, ...lines].join('\n'), {
			headers: {
				'Content-Type': 'text/csv; charset=utf-8',
				'Content-Disposition': `attachment; filename="audit-log-${stamp}.csv"`
			}
		});
	}

	return new Response(JSON.stringify({ filters, count: rows.length, events: rows }, null, 2), {
		headers: {
			'Content-Type': 'application/json; charset=utf-8',
			'Content-Disposition': `attachment; filename="audit-log-${stamp}.json"`
		}
	});
};
