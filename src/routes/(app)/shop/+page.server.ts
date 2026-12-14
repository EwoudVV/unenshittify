import fs from 'node:fs/promises';
import path from 'node:path';
import type { ShopRegion } from '@prisma/client';
import { fail, redirect } from '@sveltejs/kit';
import { CDN_API_KEY, CDN_URL } from '$app/env/private';
import { getHcaConfig } from '#lib/server/auth/config.ts';
import { MAX_SCREENSHOT_BYTES, uploadScreenshot } from '#lib/server/cdn.ts';
import { getPrecomputedPalette } from '#lib/server/imagePalette.ts';
import {
	createGrantRequest,
	loadShop,
	parseOrderForm,
	placeOrder,
	ShopProblem,
	updateUserShopRegion
} from '#lib/server/shop.ts';
import { SHOP_PROBLEMS, SHOP_REGIONS } from '#lib/shop.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) return { shop: null, loginOpen: getHcaConfig() !== null };
	const shop = await loadShop(locals.user.id);
	if (shop.items.length === 0) {
		return { shop, loginOpen: true };
	}
	const items = await Promise.all(
		shop.items.map(async (item) => ({
			...item,
			paletteBottom: (await getPrecomputedPalette(item.imageUrl || null))?.bottom ?? null
		}))
	);
	return { shop: { ...shop, items }, loginOpen: true };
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

const TYPED = [
	'quantity',
	'projectId',
	'variant',
	'addressLine1',
	'addressLine2',
	'city',
	'stateProvince',
	'zipCode',
	'country'
] as const;

type Typed = Record<(typeof TYPED)[number], string>;

function typedValues(form: FormData): Typed {
	return Object.fromEntries(
		TYPED.map((name) => [name, String(form.get(name) ?? '').slice(0, 200)])
	) as Typed;
}

export const actions: Actions = {
	order: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/account');
		const form = await request.formData();
		const order = parseOrderForm(form);
		const failed = (problem: string) =>
			fail(400, {
				itemId: order.itemId,
				problem,
				addressErrors: order.addressErrors,
				values: typedValues(form),
				addons: order.addons
			});

		if (order.itemId === null) return failed(SHOP_PROBLEMS.gone);
		if (order.quantity === null) return failed(SHOP_PROBLEMS.bad_quantity);

		let placed: { orderId: number };
		try {
			placed = await placeOrder({
				userId: locals.user.id,
				itemId: order.itemId,
				quantity: order.quantity,
				projectId: order.projectId,
				address: order.address,
				variant: order.variant,
				addons: order.addons
			});
		} catch (err) {
			if (err instanceof ShopProblem) return failed(SHOP_PROBLEMS[err.reason]);
			throw err;
		}
		redirect(303, `/shop/orders?placed=${placed.orderId}`);
	},

	setRegion: async ({ locals, request }) => {
		if (!locals.user) return fail(401, { problem: 'log in first' });
		const form = await request.formData();
		const raw = String(form.get('region') ?? '').trim();
		if (!(SHOP_REGIONS as readonly string[]).includes(raw)) {
			return fail(400, { problem: 'pick a valid region' });
		}
		await updateUserShopRegion(locals.user.id, raw as ShopRegion);
		return { region: raw as ShopRegion };
	},

	requestGrant: async ({ locals, request }) => {
		if (!locals.user) return fail(401, { grantError: 'log in first.' });
		const form = await request.formData();
		const projectId = Number(form.get('projectId'));
		const amountUsd = Number(form.get('amountUsd'));
		const noteToFulfiller = String(form.get('noteToFulfiller') ?? '').trim().slice(0, 1000);
		const rawFiles = form
			.getAll('cartScreenshot')
			.filter((f): f is File => f instanceof File && f.size > 0);

		if (!Number.isInteger(projectId) || projectId <= 0) {
			return fail(400, { grantError: 'pick a project with an approved design review.' });
		}
		if (!Number.isFinite(amountUsd) || amountUsd <= 0 || amountUsd > 10000) {
			return fail(400, { grantError: 'enter a valid grant amount in dollars.' });
		}
		if (rawFiles.length === 0) {
			return fail(400, { grantError: 'upload at least one screenshot of your cart.' });
		}
		if (rawFiles.length > 8) {
			return fail(400, { grantError: 'keep it to 8 cart screenshots or fewer.' });
		}
		for (const file of rawFiles) {
			if (file.size > MAX_SCREENSHOT_BYTES) {
				return fail(400, { grantError: 'keep each cart screenshot under 8 mb.' });
			}
		}

		const cartScreenshotUrls: string[] = [];
		for (const [idx, file] of rawFiles.entries()) {
			const uploaded = await uploadScreenshot(file, {
				apiKey: CDN_API_KEY ?? process.env.CDN_API_KEY,
				baseUrl: CDN_URL ?? process.env.CDN_URL
			});

			let url: string | null = null;
			if (uploaded.ok) {
				url = uploaded.url;
			} else if (process.env.NODE_ENV !== 'production' && uploaded.reason === 'not_set_up') {
				const bytes = new Uint8Array(await file.arrayBuffer());
				const ext = detectLocalImageExt(bytes);
				if (!ext) return fail(400, { grantError: 'use a png, jpg, or webp image.' });
				const dir = path.resolve('static/uploads/grants');
				await fs.mkdir(dir, { recursive: true });
				const filename = `grant-${Date.now()}-${idx}.${ext}`;
				await fs.writeFile(path.join(dir, filename), bytes);
				url = `/uploads/grants/${filename}`;
			}

			if (!url) {
				return fail(400, { grantError: 'couldnt upload that cart screenshot right now.' });
			}
			cartScreenshotUrls.push(url);
		}

		try {
			await createGrantRequest({
				userId: locals.user.id,
				projectId,
				amountUsd,
				cartScreenshotUrls,
				noteToFulfiller
			});
		} catch (err) {
			if (err instanceof ShopProblem) {
				return fail(400, { grantError: SHOP_PROBLEMS[err.reason] });
			}
			throw err;
		}

		return { grantRequested: true };
	}
};
