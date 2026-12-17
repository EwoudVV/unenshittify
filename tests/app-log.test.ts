import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ teamMember: { findUnique: vi.fn() } }));

vi.mock('$app/env', () => ({ dev: true }));
vi.mock('#lib/server/prisma.ts', () => ({ getPrisma: () => ({ teamMember: mocks.teamMember }) }));

import { readAppLog, record, scrub } from '../src/lib/server/appLog.ts';
import { load } from '../src/routes/(app)/admin/logs/+page.server.ts';

const user = (slackId: string) => ({ id: 1, slackId }) as unknown as App.Locals['user'];

function event(locals: Partial<App.Locals>, search = '') {
	return {
		locals,
		url: new URL(`http://localhost/admin/logs${search}`),
		setHeaders: vi.fn()
	} as unknown as Parameters<typeof load>[0];
}

describe('scrub', () => {
	it('hides env secrets and things shaped like credentials', () => {
		const text = scrub(
			'token xoxb-1234567890-abcdef and xapp-1-AAAA-12345678 key sk_cdn_abcdefgh1234 ' +
				'db postgresql://uns:hunter2pass@127.0.0.1:5432/uns auth Bearer abc.def.ghi123 ' +
				'and the secret s3cr3t-value-123',
			['s3cr3t-value-123']
		);
		expect(text).not.toContain('xoxb-1234567890');
		expect(text).not.toContain('AAAA-12345678');
		expect(text).not.toContain('abcdefgh1234');
		expect(text).not.toContain('hunter2pass');
		expect(text).not.toContain('abc.def.ghi123');
		expect(text).not.toContain('s3cr3t-value-123');
		expect(text).toContain('postgresql://uns:[hidden]@127.0.0.1');
	});
});

describe('app log file', () => {
	let dir: string;
	beforeEach(async () => {
		dir = await mkdtemp(join(tmpdir(), 'applog-'));
		process.env.APP_LOG_DIR = dir;
	});
	afterEach(async () => {
		delete process.env.APP_LOG_DIR;
		await rm(dir, { recursive: true, force: true });
	});

	it('saves lines to disk in order and reads them back', async () => {
		record('info', 'first %s', 'line');
		record('error', new Error('boom'));
		const entries = await readAppLog();
		expect(entries.map((e) => e.level)).toEqual(['info', 'error']);
		expect(entries[0].text).toBe('first line');
		expect(entries[1].text).toContain('boom');
		const raw = await readFile(join(dir, 'app-log.jsonl'), 'utf8');
		expect(raw.trim().split('\n')).toHaveLength(2);
	});
});

describe('/admin/logs', () => {
	beforeEach(() => mocks.teamMember.findUnique.mockReset());

	it('is a 404 for logged out people and for staff who arent admins', async () => {
		await expect(load(event({ user: null }))).rejects.toMatchObject({ status: 404 });
		mocks.teamMember.findUnique.mockResolvedValue({ roles: ['support', 'reviewer'] });
		await expect(load(event({ user: user('USTAFF') }))).rejects.toMatchObject({ status: 404 });
	});

	it('shows admins the newest lines first, filtered by level and search', async () => {
		mocks.teamMember.findUnique.mockResolvedValue({ roles: ['admin'] });
		record('info', 'ordinary line');
		record('warn', 'slow thing');
		record('error', 'broken thing');
		const all = await load(event({ user: user('UADMIN') }));
		const texts = (all as { entries: { text: string }[] }).entries.map((e) => e.text);
		expect(texts.indexOf('broken thing')).toBeLessThan(texts.indexOf('ordinary line'));

		const errors = (await load(event({ user: user('UADMIN') }, '?level=error'))) as {
			entries: { level: string }[];
		};
		expect(errors.entries.every((e) => e.level === 'error')).toBe(true);

		const found = (await load(event({ user: user('UADMIN') }, '?q=SLOW'))) as {
			entries: { text: string }[];
		};
		expect(found.entries.map((e) => e.text)).toEqual(['slow thing']);
	});
});
