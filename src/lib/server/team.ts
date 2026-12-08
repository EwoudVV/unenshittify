import type { Role } from '@prisma/client';
import { ALL_ROLES } from './roles.ts';

// the parts of /admin/team that dont touch the database: reading its three forms and the
// rules for who can change what. the page saves the change and logs it

/** a slack user id, like U0123ABCDE */
export const SLACK_USER_ID = /^U[A-Z0-9]{6,15}$/;

export interface RoleChange {
	slackId: string;
	roles: Role[];
}

/** whats wrong, by the field it goes with */
export interface TeamErrors {
	slackId?: string;
	roles?: string;
}

/** what was sent, so the add form can show it again */
export interface TeamValues {
	slackId: string;
	roles: string[];
}

export type TeamForm<T> =
	{ ok: true; data: T } | { ok: false; errors: TeamErrors; values: TeamValues };

/** whoever is using /admin/team: their slack id and their own roles */
export interface Actor {
	slackId: string;
	roles: readonly Role[];
}

export const NEED_A_ROLE = 'tick at least one role, or remove them instead';

function isRole(value: string): value is Role {
	return (ALL_ROLES as readonly string[]).includes(value);
}

/** roles in the same order as the checkboxes, each once */
export function sortRoles(roles: readonly string[]): Role[] {
	return ALL_ROLES.filter((role) => roles.includes(role));
}

/**
 * the roles this person can hand out. admins can hand out anything. people with team can only
 * hand out roles they have themselves, and never admin, so nobody can give out more than they have
 */
export function grantableRoles(actorRoles: readonly Role[]): Role[] {
	if (actorRoles.includes('admin')) return [...ALL_ROLES];
	if (!actorRoles.includes('team')) return [];
	return ALL_ROLES.filter((role) => role !== 'admin' && actorRoles.includes(role));
}

/** why this person cant change someones roles, or null if they can */
export function cantEditReason(
	actor: Actor,
	memberSlackId: string,
	memberRoles: readonly Role[]
): string | null {
	if (actor.roles.includes('admin')) return null;
	if (memberSlackId === actor.slackId) return 'ask an admin to change your own roles';
	if (memberRoles.includes('admin')) return 'only admins can change an admins roles';
	return null;
}

/** why this person cant remove someone from the team, or null if they can */
export function cantRemoveReason(
	actor: Actor,
	memberSlackId: string,
	memberRoles: readonly Role[]
): string | null {
	if (memberSlackId === actor.slackId) return 'you cant remove yourself';
	if (actor.roles.includes('admin')) return null;
	if (memberRoles.includes('admin')) return 'only admins can remove an admin';
	const grantable = grantableRoles(actor.roles);
	if (memberRoles.some((role) => !grantable.includes(role))) {
		return 'they have roles you cant hand out, ask an admin';
	}
	return null;
}

/**
 * the roles someone ends up with when this person saves them. ticked roles have to be ones
 * they can hand out. roles they cant hand out stay as they were (the page greys those out)
 */
export function nextRoles(
	actor: Actor,
	memberRoles: readonly Role[],
	ticked: readonly Role[]
): { ok: true; roles: Role[] } | { ok: false; error: string } {
	const grantable = grantableRoles(actor.roles);
	const refused = ticked.find((role) => !grantable.includes(role));
	if (refused === 'admin') return { ok: false, error: 'only admins can hand out admin' };
	if (refused) return { ok: false, error: `you can only hand out roles you have, not ${refused}` };
	const kept = memberRoles.filter((role) => !grantable.includes(role));
	return { ok: true, roles: sortRoles([...kept, ...ticked]) };
}

function valuesOf(form: FormData): TeamValues {
	const slackId = form.get('slackId');
	return {
		slackId: typeof slackId === 'string' ? slackId.trim() : '',
		roles: form.getAll('roles').filter((role): role is string => typeof role === 'string')
	};
}

/**
 * the ticked role boxes. a role we dont have is refused, not dropped, so a bad form
 * never saves different roles than someone meant
 */
export function readRoles(
	form: FormData
): { ok: true; roles: Role[] } | { ok: false; error: string } {
	const sent = form.getAll('roles');
	const roles = sent.filter((role): role is Role => typeof role === 'string' && isRole(role));
	if (roles.length < sent.length) return { ok: false, error: 'thats not one of the roles' };
	return { ok: true, roles: sortRoles(roles) };
}

/**
 * the roles form on each row. this only reads it: the page checks who may change whom
 * (cantEditReason, nextRoles), and that someone still has a role afterwards
 */
export function parseRolesForm(form: FormData, actor: Actor): TeamForm<RoleChange> {
	const values = valuesOf(form);
	const read = readRoles(form);
	const errors: TeamErrors = {};
	if (!values.slackId) errors.slackId = 'whose roles are these?';
	if (!read.ok) errors.roles = read.error;
	// admins cant drop their own admin, so theres always one left
	else if (
		values.slackId === actor.slackId &&
		actor.roles.includes('admin') &&
		!read.roles.includes('admin')
	) {
		errors.roles = 'you cant take admin away from yourself';
	}
	if (!read.ok || errors.slackId || errors.roles) return { ok: false, errors, values };
	return { ok: true, data: { slackId: values.slackId, roles: read.roles } };
}

/** the add form at the bottom: a slack id and at least one role */
export function parseAddForm(form: FormData): TeamForm<RoleChange> {
	const values = valuesOf(form);
	const read = readRoles(form);
	const errors: TeamErrors = {};
	if (!values.slackId) errors.slackId = 'whats their slack id?';
	else if (!SLACK_USER_ID.test(values.slackId)) {
		errors.slackId = 'thats not a slack id. they look like U0123ABCDE';
	}
	if (!read.ok) errors.roles = read.error;
	else if (read.roles.length === 0) errors.roles = 'tick at least one role';
	if (!read.ok || errors.slackId || errors.roles) return { ok: false, errors, values };
	return { ok: true, data: { slackId: values.slackId, roles: read.roles } };
}

/** the remove button on each row. nobody can remove themselves, same reason as above */
export function parseRemoveForm(
	form: FormData,
	actorSlackId: string
): TeamForm<{ slackId: string }> {
	const values = valuesOf(form);
	if (!values.slackId) return { ok: false, errors: { slackId: 'who should go?' }, values };
	if (values.slackId === actorSlackId) {
		return { ok: false, errors: { slackId: 'you cant remove yourself' }, values };
	}
	return { ok: true, data: { slackId: values.slackId } };
}
