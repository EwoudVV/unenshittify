import { fail, redirect } from '@sveltejs/kit';
import { resolveMarkdownEmojis } from '#lib/server/emojis.ts';
import {
	createShopGrantRequest,
	loadGrantRequests,
	loadShopGrantRequests
} from '#lib/server/shop.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/shop');

	const [requests, grants] = await Promise.all([
		loadShopGrantRequests(locals.user.id),
		loadGrantRequests(locals.user.id)
	]);

	const emojiText = requests
		.flatMap((r) => [r.noteFromFulfiller ?? '', r.noteToFulfiller ?? ''])
		.filter(Boolean)
		.join('\n');
	const emojis = emojiText ? await resolveMarkdownEmojis(emojiText) : {};

	return {
		requests,
		grants,
		emojis
	};
};

function parseGrantLinks(raw: string): { links: string[]; invalid: string[] } {
	const parts = raw
		.split(',')
		.map((s) => s.trim())
		.filter(Boolean);
	const links: string[] = [];
	const invalid: string[] = [];
	for (const part of parts) {
		if (/^https?:\/\/\S+$/i.test(part)) {
			links.push(part);
		} else {
			invalid.push(part);
		}
	}
	return { links, invalid };
}

export const actions: Actions = {
	create: async ({ locals, request }) => {
		if (!locals.user) return fail(401, { requestError: 'log in first.' });
		const form = await request.formData();
		const typeRaw = String(form.get('type') ?? '').trim();
		const type = typeRaw === 'merge' || typeRaw === 'cancel' ? typeRaw : null;
		const linksRaw = String(form.get('grantLinks') ?? '').trim();
		const noteToFulfiller = String(form.get('noteToFulfiller') ?? '').trim().slice(0, 1000);

		if (!type) {
			return fail(400, { requestError: 'pick merge or cancel.' });
		}

		const { links, invalid } = parseGrantLinks(linksRaw);
		if (invalid.length > 0) {
			return fail(400, {
				requestError: `invalid grant link: ${invalid[0]} (use full https:// urls separated by commas).`
			});
		}
		if (type === 'merge' && links.length < 2) {
			return fail(400, {
				requestError: 'add at least 2 grant links separated by commas to merge.'
			});
		}
		if (type === 'cancel' && links.length < 1) {
			return fail(400, { requestError: 'add the grant link you want to cancel.' });
		}

		await createShopGrantRequest({
			userId: locals.user.id,
			type,
			grantLinks: links,
			noteToFulfiller
		});

		return { created: true };
	}
};
