import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({
	DATABASE_URL: 'postgres://test',
	INITIAL_STAFF_IDS: '',
	SLACK_BOT_TOKEN: 'xoxb-test',
	SLACK_SHIPLOG_CHANNEL_ID: undefined
}));

const slack = { chat: { postMessage: vi.fn(), delete: vi.fn() } };
vi.mock('../src/lib/server/tickets/runtime.ts', () => ({ getSlackWebClient: () => slack }));

const db = { ship: { findUnique: vi.fn(), count: vi.fn(), update: vi.fn(), findMany: vi.fn() } };
vi.mock('../src/lib/server/prisma.ts', () => ({ getPrisma: () => db }));

import {
	postShiplog,
	shareReview,
	shiplogMessage,
	type ShiplogPost,
	unshareProject
} from '../src/lib/server/shiplog.ts';

const base: ShiplogPost = {
	makerSlackId: 'UMAKER',
	reviewerSlackId: 'UREVIEW',
	projectName: 'plainnotes',
	replacesWhat: 'evernote',
	status: 'approved',
	shipType: null,
	isUpdate: false,
	quickCheck: false,
	note: 'clean code, nice demo',
	demoUrl: 'https://plainnotes.example',
	repoUrl: 'https://github.com/maya/plainnotes'
};

beforeEach(() => {
	vi.clearAllMocks();
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	process.env.SLACK_SHIPLOG_CHANNEL_ID = 'CSHIPLOG';
});

afterEach(() => {
	delete process.env.SLACK_SHIPLOG_CHANNEL_ID;
	vi.restoreAllMocks();
});

describe('what the shiplog says', () => {
	it('names the maker, the project, what it replaces and the reviewer', () => {
		const text = shiplogMessage(base);
		expect(text.split('\n')).toEqual([
			'<@UMAKER> shipped *plainnotes*, a replacement for evernote, and <@UREVIEW> approved it!',
			'> clean code, nice demo',
			'demo: https://plainnotes.example · code: https://github.com/maya/plainnotes'
		]);
	});

	it('says approved when hours got cut, without saying so', () => {
		const text = shiplogMessage({ ...base, status: 'approved_with_hours_cut' });
		expect(text).toContain('and <@UREVIEW> approved it!');
		expect(text).not.toMatch(/cut|hours/);
	});

	it('has its own words for a design review and for an update', () => {
		expect(shiplogMessage({ ...base, shipType: 'design', demoUrl: null })).toContain(
			'<@UMAKER> got the design of *plainnotes*, a replacement for evernote approved by <@UREVIEW>. on to building it!'
		);
		expect(shiplogMessage({ ...base, isUpdate: true })).toContain(
			'<@UMAKER> shipped an update to *plainnotes*'
		);
	});

	it('says a sent back ship isnt rejected, and leaves the links out', () => {
		const review = shiplogMessage({ ...base, status: 'sent_back', note: 'add a readme' });
		expect(review.split('\n')).toEqual([
			'<@UMAKER>, *plainnotes* got sent back by <@UREVIEW>. it isnt rejected: fix it and ship again.',
			'> add a readme'
		]);
		const quick = shiplogMessage({ ...base, status: 'sent_back', quickCheck: true });
		expect(quick).toContain('got sent back at the quick check by <@UREVIEW>');
	});

	it('escapes everything people typed, so nobody can ping the channel', () => {
		const text = shiplogMessage({
			...base,
			projectName: 'a <b> & c',
			replacesWhat: 'x <!channel>',
			note: 'hi <!here>'
		});
		expect(text).toContain('*a &lt;b&gt; &amp; c*');
		expect(text).toContain('x &lt;!channel&gt;');
		expect(text).toContain('> hi &lt;!here&gt;');
		expect(text).not.toMatch(/<!(channel|here)>/);
	});

	it('copes without a slack id, a note or links', () => {
		const text = shiplogMessage({
			...base,
			makerSlackId: null,
			reviewerSlackId: null,
			replacesWhat: null,
			note: null,
			demoUrl: null,
			repoUrl: null
		});
		expect(text).toBe('someone shipped *plainnotes*, and the team approved it!');
	});
});

describe('posting', () => {
	it('stays off without a channel, and never posts rejections', async () => {
		delete process.env.SLACK_SHIPLOG_CHANNEL_ID;
		expect(await postShiplog(base)).toBeNull();
		process.env.SLACK_SHIPLOG_CHANNEL_ID = 'CSHIPLOG';
		expect(await postShiplog({ ...base, status: 'rejected' })).toBeNull();
		expect(slack.chat.postMessage).not.toHaveBeenCalled();
	});

	it('posts to the shiplog without link previews and says where it went', async () => {
		slack.chat.postMessage.mockResolvedValue({ ok: true, ts: '1796.000100' });
		expect(await postShiplog(base)).toBe('CSHIPLOG/1796.000100');
		expect(slack.chat.postMessage).toHaveBeenCalledWith(
			expect.objectContaining({ channel: 'CSHIPLOG', unfurl_links: false, unfurl_media: false })
		);
	});

	it('gives up quietly when slack says no', async () => {
		slack.chat.postMessage.mockRejectedValue({ data: { error: 'not_in_channel' } });
		expect(await postShiplog(base)).toBeNull();
		expect(console.warn).toHaveBeenCalledWith('wipey couldnt post to the shiplog (not_in_channel)');
	});
});

const shipRow = (over: Record<string, unknown> = {}, project: Record<string, unknown> = {}) => ({
	status: 'approved',
	shipType: null,
	demoUrl: 'https://plainnotes.example',
	projectId: 7,
	...over,
	project: {
		name: 'plainnotes',
		replacesWhat: 'evernote',
		repoUrl: 'https://github.com/maya/plainnotes',
		isHidden: false,
		deletedAt: null,
		user: { slackId: 'UMAKER' },
		...project
	}
});

describe('sharing a review', () => {
	const share = { shipId: 12, reviewerSlackId: 'UREVIEW', note: 'nice', quickCheck: false };

	it('never posts a hidden (test or fraud) project', async () => {
		db.ship.findUnique.mockResolvedValue(shipRow({}, { isHidden: true }));
		await shareReview(share);
		expect(slack.chat.postMessage).not.toHaveBeenCalled();
	});

	it('never posts a rejection', async () => {
		db.ship.findUnique.mockResolvedValue(shipRow({ status: 'rejected' }));
		await shareReview(share);
		expect(slack.chat.postMessage).not.toHaveBeenCalled();
	});

	it('calls it an update after an earlier approved ship, and saves where it posted', async () => {
		db.ship.findUnique.mockResolvedValue(shipRow());
		db.ship.count.mockResolvedValue(1);
		slack.chat.postMessage.mockResolvedValue({ ok: true, ts: '1796.000200' });
		await shareReview(share);
		expect(slack.chat.postMessage.mock.calls[0][0].text).toContain(
			'shipped an update to *plainnotes*'
		);
		expect(db.ship.count).toHaveBeenCalledWith({
			where: expect.objectContaining({ projectId: 7, id: { lt: 12 }, NOT: { shipType: 'design' } })
		});
		expect(db.ship.update).toHaveBeenCalledWith({
			where: { id: 12 },
			data: { shiplogPost: 'CSHIPLOG/1796.000200' }
		});
	});

	it('posts sent back ships from the quick check too', async () => {
		db.ship.findUnique.mockResolvedValue(shipRow({ status: 'sent_back' }));
		slack.chat.postMessage.mockResolvedValue({ ok: true, ts: '1796.000300' });
		await shareReview({ ...share, quickCheck: true, note: 'repo is private' });
		const text = slack.chat.postMessage.mock.calls[0][0].text;
		expect(text).toContain('got sent back at the quick check by <@UREVIEW>');
		expect(db.ship.count).not.toHaveBeenCalled();
	});

	it('does nothing at all while the shiplog is off', async () => {
		delete process.env.SLACK_SHIPLOG_CHANNEL_ID;
		await shareReview(share);
		expect(db.ship.findUnique).not.toHaveBeenCalled();
	});

	it('never throws, even when the database does', async () => {
		db.ship.findUnique.mockRejectedValue(new Error('db down'));
		await expect(shareReview(share)).resolves.toBeUndefined();
		expect(console.warn).toHaveBeenCalled();
	});
});

describe('hiding a project', () => {
	it('deletes its posts, counts already-gone ones, and keeps ones slack wouldnt delete', async () => {
		db.ship.findMany.mockResolvedValue([
			{ id: 1, shiplogPost: 'CSHIPLOG/1.1' },
			{ id: 2, shiplogPost: 'COLD/2.2' },
			{ id: 3, shiplogPost: 'CSHIPLOG/3.3' }
		]);
		slack.chat.delete
			.mockResolvedValueOnce({ ok: true })
			.mockRejectedValueOnce({ data: { error: 'message_not_found' } })
			.mockRejectedValueOnce({ data: { error: 'ratelimited' } });
		expect(await unshareProject(7)).toBe(2);
		expect(slack.chat.delete).toHaveBeenNthCalledWith(1, { channel: 'CSHIPLOG', ts: '1.1' });
		expect(slack.chat.delete).toHaveBeenNthCalledWith(2, { channel: 'COLD', ts: '2.2' });
		expect(db.ship.update).toHaveBeenCalledTimes(2);
		expect(db.ship.update).not.toHaveBeenCalledWith(expect.objectContaining({ where: { id: 3 } }));
	});
});
