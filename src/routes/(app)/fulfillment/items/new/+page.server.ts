import { fail, redirect } from '@sveltejs/kit';
import { requireStaff } from '#lib/server/access.ts';
import { readItemForm, shopkeeper, uploadsOpen } from '#lib/server/fulfillment.ts';
import { createItem } from '#lib/server/shop.ts';
import type { Actions, PageServerLoad } from './$types';

// adding an item to the shop. fulfillment and admins only, everyone else gets a 404
export const load: PageServerLoad = async ({ locals }) => {
	await requireStaff(locals, 'fulfillment');
	return {
		// new items start off, so a drop can be set up before it goes live
		values: { name: '', description: '', kind: '', isActive: '' } as Record<string, string>,
		uploadsOpen: uploadsOpen()
	};
};

export const actions: Actions = {
	default: async ({ locals, request }) => {
		const staff = await shopkeeper(locals);
		const read = await readItemForm(await request.formData(), 'required');
		if (!read.ok) return fail(400, { values: read.values, errors: read.errors });
		await createItem(staff, read.fields);
		redirect(303, '/fulfillment/items?done=added');
	}
};
