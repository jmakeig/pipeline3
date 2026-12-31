import { error } from '@sveltejs/kit';
import { redirect_to_canonical } from '#lib/server/canonical.ts';
import { api } from '#lib/server/index.ts';
import {
	get_customer_url,
	get_new_event_url,
	get_url_name,
} from '#lib/urls.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url }) => {
	const customer = await api.find_customer(params.customer);
	if (!customer) error(404);
	redirect_to_canonical(url, get_customer_url(customer));

	const [workloads, events, choices, participants] = await Promise.all([
		api.list_workloads(customer.id),
		api.list_events({ type: 'customer', id: customer.id }),
		api.list_choices(),
		api.list_participants(),
	]);
	return {
		customer,
		workloads,
		events,
		choices,
		participants,
		added: url.searchParams.get('added'),
		add_event_url: get_new_event_url({ customer: get_url_name(customer) }),
	};
};
