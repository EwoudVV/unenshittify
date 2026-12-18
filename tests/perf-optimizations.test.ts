import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	prisma: {
		project: { findFirst: vi.fn() },
		journalEntry: { findMany: vi.fn() }
	},
	resolveMarkdownEmojis: vi.fn(async () => ({}))
}));

vi.mock('$app/env/private', () => ({
	DATABASE_URL: 'postgres://test',
	INITIAL_STAFF_IDS: '',
	HACKATIME_URL: ''
}));
vi.mock('#lib/server/prisma.ts', () => ({ getPrisma: () => mocks.prisma }));
vi.mock('#lib/server/emojis.ts', () => ({
	resolveMarkdownEmojis: mocks.resolveMarkdownEmojis
}));

import { emitUserEvent, subscribeUserEvents } from '../src/lib/server/events.ts';
import { GET as streamJournals } from '../src/routes/api/projects/[id]/journals/stream/+server.ts';

describe('SSE user event bus', () => {
	it('delivers shell invalidation events to active subscribers and cleans up on unsubscribe', () => {
		const received: string[] = [];
		const unsub = subscribeUserEvents(42, (topic) => received.push(topic));

		emitUserEvent(42, 'shell');
		emitUserEvent(99, 'shell');
		expect(received).toEqual(['shell']);

		unsub();
		emitUserEvent(42, 'shell');
		expect(received).toEqual(['shell']);
	});
});

describe('continuous journal stream endpoint', () => {
	it('rejects unauthenticated requests with 401', async () => {
		await expect(
			streamJournals({
				locals: { user: null },
				params: { id: '10' },
				url: new URL('https://example.com/api/projects/10/journals/stream'),
				request: new Request('https://example.com/api/projects/10/journals/stream')
			} as never)
		).rejects.toMatchObject({ status: 401 });
	});

	it('streams remaining journal entries in ordered NDJSON chunks', async () => {
		mocks.prisma.project.findFirst.mockResolvedValue({ id: 10 });
		const makeRow = (id: number, iso: string) => ({
			id,
			title: `Entry ${id}`,
			content: `Body ${id}`,
			timeLogged: 1.5,
			lapseUrl: null,
			loggedAt: new Date(iso)
		});
		mocks.prisma.journalEntry.findMany
			.mockResolvedValueOnce([
				makeRow(5, '2026-12-10T10:00:00Z'),
				makeRow(4, '2026-12-09T10:00:00Z'),
				makeRow(3, '2026-12-08T10:00:00Z'),
				makeRow(2, '2026-12-07T10:00:00Z'),
				makeRow(1, '2026-12-06T10:00:00Z')
			])
			.mockResolvedValueOnce([makeRow(0, '2026-12-05T10:00:00Z')]);

		const res = await streamJournals({
			locals: { user: { id: 7 } },
			params: { id: '10' },
			url: new URL(
				'https://example.com/api/projects/10/journals/stream?before=2026-12-11T10:00:00Z&beforeId=6'
			),
			request: new Request('https://example.com/api/projects/10/journals/stream')
		} as never);

		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toContain('application/x-ndjson');

		const text = await res.text();
		const chunks = text
			.trim()
			.split('\n')
			.map((line) => JSON.parse(line) as { entries: Array<{ id: number }> });

		expect(chunks).toHaveLength(2);
		expect(chunks[0].entries.map((e) => e.id)).toEqual([5, 4, 3, 2, 1]);
		expect(chunks[1].entries.map((e) => e.id)).toEqual([0]);
	});
});
