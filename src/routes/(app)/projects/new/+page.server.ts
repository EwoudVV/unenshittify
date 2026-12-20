import { CDN_API_KEY, CDN_URL, HACKATIME_URL } from '$app/env/private';
import { fail, redirect } from '@sveltejs/kit';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getHackatimeConfig } from '#lib/server/auth/config.ts';
import {
	convertImageToWebp,
	MAX_SCREENSHOT_BYTES,
	uploadScreenshot
} from '#lib/server/cdn.ts';
import { fetchHackatimeProjects } from '#lib/server/hackatime.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import { createProject, parseForm, projectSchema } from '#lib/server/projects.ts';
import type { Actions, PageServerLoad } from './$types';

function signedIn(user: App.Locals['user']): NonNullable<App.Locals['user']> {
	if (!user) redirect(303, '/account');
	return user;
}

export const load: PageServerLoad = async ({ locals }) => {
	const user = signedIn(locals.user);
	const identifier = user.hackatimeId ?? user.slackId;
	const baseUrl = (HACKATIME_URL || process.env.HACKATIME_URL || '').trim() || undefined;

	const hackatimeDataPromise = identifier
		? fetchHackatimeProjects(identifier, { baseUrl })
				.catch(() => ({
					ok: false as const,
					reason: 'unavailable' as const
				}))
				.then((rawLookup) => ({
					state: rawLookup.ok ? ('ok' as const) : rawLookup.reason,
					options: rawLookup.ok
						? rawLookup.projects.map((p) => ({ name: p.name, seconds: p.seconds }))
						: [],
					projects: rawLookup.ok
						? rawLookup.projects
								.filter((p) => p.seconds > 0)
								.map((p) => ({ name: p.name, seconds: p.seconds }))
								.sort((a, b) => b.seconds - a.seconds || a.name.localeCompare(b.name))
						: []
				}))
		: Promise.resolve({
				state: 'not_linked' as const,
				options: [] as Array<{ name: string; seconds: number }>,
				projects: [] as Array<{ name: string; seconds: number }>
			});

	return {
		hackatimeLinkOpen: getHackatimeConfig() !== null,
		hackatimeOptions: hackatimeDataPromise.then((d) => d.options),
		hackatimeMeta: hackatimeDataPromise.then((d) => ({ state: d.state, projects: d.projects }))
	};
};

function detectLocalImageExt(bytes: Uint8Array): string | null {
	if (
		bytes.length >= 8 &&
		bytes[0] === 0x89 &&
		bytes[1] === 0x50 &&
		bytes[2] === 0x4e &&
		bytes[3] === 0x47
	) {
		return 'png';
	}
	if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
		return 'jpg';
	}
	if (
		bytes.length >= 12 &&
		bytes[0] === 0x52 &&
		bytes[1] === 0x49 &&
		bytes[2] === 0x46 &&
		bytes[3] === 0x46 &&
		bytes[8] === 0x57 &&
		bytes[9] === 0x45 &&
		bytes[10] === 0x42 &&
		bytes[11] === 0x50
	) {
		return 'webp';
	}
	return null;
}

export const actions: Actions = {
	create: async ({ request, locals }) => {
		const user = signedIn(locals.user);
		const form = await request.formData();

		const parsed = parseForm(projectSchema, form);
		if (!parsed.ok) return fail(400, { values: parsed.values, errors: parsed.errors });

		const rawCover = String(form.get('coverImageUrl') ?? '').trim();
		const coverImageUrl =
			rawCover && (/^https?:\/\//i.test(rawCover) || rawCover.startsWith('/uploads/covers/'))
				? rawCover
				: null;

		const project = await createProject(user.id, parsed.data);
		if (coverImageUrl) {
			await getPrisma().project.update({
				where: { id: project.id },
				data: { coverImageUrl }
			});
		}
		redirect(303, `/projects/${project.id}`);
	},

	uploadCover: async ({ locals, request }) => {
		signedIn(locals.user);
		const form = await request.formData();
		const raw = form.get('cover');
		const file = raw instanceof File && raw.size > 0 ? raw : null;
		if (!file) return fail(400, { coverError: 'pick an image file first.' });
		if (file.size > MAX_SCREENSHOT_BYTES) {
			return fail(400, { coverError: 'keep cover images under 8 mb.' });
		}

		const uploaded = await uploadScreenshot(file, {
			apiKey: CDN_API_KEY ?? process.env.CDN_API_KEY,
			baseUrl: CDN_URL ?? process.env.CDN_URL
		});

		if (uploaded.ok) {
			return { coverUrl: uploaded.url };
		}
		if (process.env.NODE_ENV !== 'production' && uploaded.reason === 'not_set_up') {
			const rawBytes = new Uint8Array(await file.arrayBuffer());
			const ext = detectLocalImageExt(rawBytes);
			if (!ext) return fail(400, { coverError: 'use a png, jpg, or webp image.' });
			const type = ext === 'png' ? 'image/png' : ext === 'jpg' ? 'image/jpeg' : 'image/webp';
			const converted = await convertImageToWebp(rawBytes, { ext, type });
			const dir = path.resolve('static/uploads/covers');
			await fs.mkdir(dir, { recursive: true });
			const filename = `draft-${Date.now()}.${converted.ext}`;
			await fs.writeFile(path.join(dir, filename), converted.bytes);
			return { coverUrl: `/uploads/covers/${filename}` };
		}
		return fail(400, { coverError: 'couldnt upload that image right now.' });
	}
};
