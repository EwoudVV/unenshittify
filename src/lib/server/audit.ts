import type { ActorType, Prisma } from '@prisma/client';
import { getPrisma } from './prisma.ts';

export interface AuditEventInput {
	actorType: ActorType;
	/** a users.id, a slack id for staff, or 'wipey' / 'system' */
	actorId: string;
	/** what part of the site, like 'project' or 'ship' */
	domain: string;
	/** domain.verb, like 'project.create' */
	action: string;
	targetType: string;
	targetId: string;
	projectId?: number;
	affectedUserId?: number;
	/** only what changed, never addresses or birthdays */
	details?: Prisma.InputJsonValue;
}

/**
 * saves one row in audit_events. the staff project timeline and /admin/log read these.
 * pass the transaction when there is one, so the event and the change land together
 */
export async function logEvent(
	event: AuditEventInput,
	db: Prisma.TransactionClient = getPrisma()
): Promise<void> {
	await db.auditEvent.create({ data: { ...event, details: event.details ?? {} } });
}
