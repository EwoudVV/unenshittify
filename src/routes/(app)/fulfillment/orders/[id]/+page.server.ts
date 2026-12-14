import { GITHUB_TOKEN } from '$app/env/private';
import { error, fail, redirect } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import { idFrom, shopkeeper } from '#lib/server/fulfillment.ts';
import { parseGithubRepo } from '#lib/server/github.ts';
import { dmOrderUpdate } from '#lib/server/notify.ts';
import { getPrisma } from '#lib/server/prisma.ts';
import {
	fulfillOrder,
	loadOrderForStaff,
	type OrderChange,
	parseFulfillForm,
	parseRefuseForm,
	partsProjects,
	refuseOrder,
	saveOrderNote,
	ShopProblem
} from '#lib/server/shop.ts';
import { fetchPublicSlackProfile } from '#lib/server/slackProfiles.ts';
import { orderLabel, SHOP_PROBLEMS } from '#lib/shop.ts';
import type { Actions, PageServerLoad } from './$types';

/** the staff note on an order. makers never see it */
const NOTE_MAX = 2000;

const BOM_CACHE_TTL_MS = 10 * 60 * 1000;
const bomRowsCache = ((globalThis as { __hwBomRowsCache?: Map<string, { rows: string[][]; expiresAt: number }> })
	.__hwBomRowsCache ??= new Map());

async function fetchRepoBomRows(repoUrl: string | null | undefined): Promise<string[][]> {
	const parsed = parseGithubRepo(repoUrl ?? '');
	if (!parsed) return [];
	const cacheKey = `${parsed.owner.toLowerCase()}/${parsed.repo.toLowerCase()}`;
	const cached = bomRowsCache.get(cacheKey);
	if (cached && cached.expiresAt > Date.now()) {
		return cached.rows;
	}

	const token = (GITHUB_TOKEN ?? process.env.GITHUB_TOKEN ?? '').trim();
	const headers: Record<string, string> = {
		Accept: 'application/vnd.github+json',
		'User-Agent': 'unenshittify-fulfillment'
	};
	if (token) headers.Authorization = `Bearer ${token}`;

	try {
		const res = await fetch(
			`https://api.github.com/repos/${parsed.owner}/${parsed.repo}/git/trees/HEAD?recursive=1`,
			{ headers, signal: AbortSignal.timeout(3000) }
		);
		if (!res.ok) return cached?.rows ?? [];
		const tree = (await res.json()) as { tree?: Array<{ path?: string; type?: string }> };
		const bomPath = tree.tree?.find(
			(e) => e.type === 'blob' && typeof e.path === 'string' && /(^|\/)bom[^/]*\.csv$/i.test(e.path)
		)?.path;
		if (!bomPath) {
			bomRowsCache.set(cacheKey, { rows: [], expiresAt: Date.now() + BOM_CACHE_TTL_MS });
			return [];
		}
		const rawRes = await fetch(
			`https://raw.githubusercontent.com/${parsed.owner}/${parsed.repo}/HEAD/${bomPath}`,
			{ signal: AbortSignal.timeout(3000) }
		);
		if (!rawRes.ok) return cached?.rows ?? [];
		const csv = await rawRes.text();
		const rows: string[][] = [];
		let row: string[] = [];
		let cell = '';
		let inQuotes = false;
		for (let i = 0; i < csv.length; i++) {
			const ch = csv[i];
			if (ch === '"') {
				if (inQuotes && csv[i + 1] === '"') {
					cell += '"';
					i++;
				} else {
					inQuotes = !inQuotes;
				}
			} else if (ch === ',' && !inQuotes) {
				row.push(cell.trim());
				cell = '';
			} else if ((ch === '\n' || ch === '\r') && !inQuotes) {
				if (ch === '\r' && csv[i + 1] === '\n') i++;
				row.push(cell.trim());
				if (row.some((c) => c.length > 0)) rows.push(row);
				row = [];
				cell = '';
				if (rows.length >= 40) break;
			} else {
				cell += ch;
			}
		}
		if (rows.length < 40 && (cell.length > 0 || row.length > 0)) {
			row.push(cell.trim());
			if (row.some((c) => c.length > 0)) rows.push(row);
		}
		bomRowsCache.set(cacheKey, { rows, expiresAt: Date.now() + BOM_CACHE_TTL_MS });
		return rows;
	} catch {
		return cached?.rows ?? [];
	}
}

// one order with everything the shopkeeper needs, the address included. only fulfillment and
// admins get here: everyone else gets a 404
export const load: PageServerLoad = async ({ locals, params }) => {
	const { user, access } = await requireStaff(locals, 'fulfillment');
	const order = await loadOrderForStaff(idFrom(params.id));
	if (!order) error(404, 'Not found');

	const u = order.user as {
		id: number;
		firstName: string;
		lastName: string;
		slackId: string | null;
		slackUsername?: string | null;
		slackAvatarUrl?: string | null;
		email: string;
	};
	let makerHandle = u.slackUsername ?? null;
	let makerAvatar = u.slackAvatarUrl ?? null;
	if (u.slackId && (!makerHandle || !makerAvatar)) {
		try {
			const profile = await fetchPublicSlackProfile(u.slackId);
			if (profile) {
				makerHandle = makerHandle || profile.name || null;
				makerAvatar = makerAvatar || profile.avatar || null;
				const prisma = getPrisma();
				if (prisma.user?.update) {
					await prisma.user.update({
						where: { id: u.id },
						data: {
							...(profile.name ? { slackUsername: profile.name } : {}),
							...(profile.avatar ? { slackAvatarUrl: profile.avatar } : {})
						}
					});
				}
			}
		} catch {
			// non-fatal if Slack profile lookup fails
		}
	}

	let hwGrant: {
		repoUrl: string | null;
		bomTotal: number;
		bomGiven: number;
		bomLeft: number;
		bomRows: string[][];
	} | null = null;

	if (order.orderKind === 'hw_grant' && order.project) {
		const [partsList, bomRows] = await Promise.all([
			partsProjects(getPrisma(), order.user.id, order.project.id).catch(() => []),
			fetchRepoBomRows(order.project.repoUrl)
		]);
		const pInfo = partsList[0];
		const bomTotal = pInfo?.bomTotal ?? 0;
		const countsInGiven = order.status === 'pending' || order.status === 'fulfilled';
		const currentCounted = countsInGiven ? Number(order.approvedAmountUsd ?? order.totalRolls) : 0;
		const priorGiven = Math.max(0, (pInfo?.given ?? 0) - currentCounted);
		hwGrant = {
			repoUrl: order.project.repoUrl ?? null,
			bomTotal,
			bomGiven: priorGiven,
			bomLeft: Math.max(0, bomTotal - priorGiven),
			bomRows
		};
	}

	const name = (person: { firstName: string; lastName: string }) =>
		`${person.firstName} ${person.lastName}`.trim();
	return {
		order: {
			id: order.id,
			orderKind: order.orderKind,
			status: order.status,
			what:
				order.orderKind === 'hw_grant'
					? `hardware grant · ${order.project?.name ?? 'project'}`
					: orderLabel(order.shopItem.name, order.quantity, order.shopItem.kind, order.options),
			quantity: order.quantity,
			// what they picked and what each one added, copied from the item when they ordered
			options: order.options,
			rolls: order.totalRolls,
			approvedAmountUsd: order.approvedAmountUsd,
			cartScreenshotUrls: order.cartScreenshotUrls,
			noteToFulfiller: order.noteToFulfiller,
			region: order.region,
			requestedAt: order.requestedAt.toISOString(),
			item: order.shopItem,
			maker: {
				id: order.user.id,
				name: name(order.user),
				slackId: order.user.slackId,
				handle: makerHandle,
				avatar: makerAvatar,
				email: order.user.email,
				country: order.user.country
			},
			project: order.project,
			hwGrant,
			address: order.shippingAddress,
			trackingUrl: order.trackingUrl,
			fulfillmentNotes: order.fulfillmentNotes,
			internalNotes: order.internalNotes,
			decisionReason: order.decisionReason,
			handledBy: order.handledByUser ? name(order.handledByUser) : null
		},
		// shop.ts refuses a decision on your own order, so the page doesnt offer one
		own: order.user.id === user.id,
		// the staff project page needs the quick check, so people with only fulfillment get the name
		projectLinks: access.quickCheck
	};
};

/**
 * after a decision wipey tells them, then back to the queue. not awaited: slack's client
 * retries for a long time when slack is down, and dmOrderUpdate catches its own errors
 */
function finish(change: OrderChange, origin: string): never {
	void dmOrderUpdate({ ...change, ordersUrl: `${origin}/shop/orders` });
	redirect(303, `/fulfillment?done=${change.status}`);
}

export const actions: Actions = {
	fulfill: async ({ locals, params, request, url }) => {
		const staff = await shopkeeper(locals);
		const orderId = idFrom(params.id);
		const formData = await request.formData();
		const parsed = parseFulfillForm(formData);
		if (!parsed.ok) {
			return fail(400, { form: 'fulfill', values: parsed.values, errors: parsed.errors });
		}
		const rawApproved = String(formData.get('approvedAmountUsd') ?? '').trim();
		const approvedAmountUsd = rawApproved ? Number(rawApproved) : null;
		let change: OrderChange;
		try {
			change = await fulfillOrder(staff, orderId, {
				trackingUrl: parsed.trackingUrl,
				note: parsed.note,
				...(approvedAmountUsd !== null && Number.isFinite(approvedAmountUsd) && approvedAmountUsd > 0
					? { approvedAmountUsd }
					: {})
			});
		} catch (err) {
			if (err instanceof ShopProblem) {
				return fail(409, {
					form: 'fulfill',
					values: { trackingUrl: parsed.trackingUrl ?? '', note: parsed.note ?? '' },
					problem: SHOP_PROBLEMS[err.reason]
				});
			}
			throw err;
		}
		return finish(change, url.origin);
	},

	refuse: async ({ locals, params, request, url }) => {
		const staff = await shopkeeper(locals);
		const orderId = idFrom(params.id);
		const parsed = parseRefuseForm(await request.formData());
		if (!parsed.ok) {
			return fail(400, { form: 'refuse', values: parsed.values, errors: parsed.errors });
		}
		let change: OrderChange;
		try {
			change = await refuseOrder(staff, orderId, {
				status: parsed.status,
				reason: parsed.reason
			});
		} catch (err) {
			if (err instanceof ShopProblem) {
				return fail(409, {
					form: 'refuse',
					values: { decision: parsed.status, reason: parsed.reason },
					problem: SHOP_PROBLEMS[err.reason]
				});
			}
			throw err;
		}
		return finish(change, url.origin);
	},

	// the staff note. saving it empty clears it
	note: async ({ locals, params, request }) => {
		const staff = await shopkeeper(locals);
		const orderId = idFrom(params.id);
		const raw = (await request.formData()).get('internalNote');
		const note = typeof raw === 'string' ? raw.trim() : '';
		if (note.length > NOTE_MAX) {
			return fail(400, {
				form: 'note',
				values: { internalNote: note },
				errors: { internalNote: `keep it under ${NOTE_MAX} characters` }
			});
		}
		try {
			await saveOrderNote(staff, orderId, note || null);
		} catch (err) {
			if (err instanceof ShopProblem) {
				return fail(409, {
					form: 'note',
					values: { internalNote: note },
					problem: SHOP_PROBLEMS[err.reason]
				});
			}
			throw err;
		}
		return { form: 'note', saved: note ? 'saved' : 'cleared' };
	}
};
