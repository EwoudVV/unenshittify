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

function isRole(value: string): value is Role {
	return (ALL_ROLES as readonly string[]).includes(value);
}

/** roles in the same order as the checkboxes, each once */
export function sortRoles(roles: readonly string[]): Role[] {
	return ALL_ROLES.filter((role) => roles.includes(role));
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

/** the roles form on each row */
export function parseRolesForm(form: FormData, actorSlackId: string): TeamForm<RoleChange> {
	const values = valuesOf(form);
	const read = readRoles(form);
	const errors: TeamErrors = {};
	if (!values.slackId) errors.slackId = 'whose roles are these?';
	if (!read.ok) errors.roles = read.error;
	else if (read.roles.length === 0) errors.roles = 'tick at least one role, or remove them instead';
	// only admins change roles and none can drop their own admin, so theres always one left
	else if (values.slackId === actorSlackId && !read.roles.includes('admin')) {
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
