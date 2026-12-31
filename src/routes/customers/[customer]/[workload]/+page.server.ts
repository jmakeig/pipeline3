import { error } from '@sveltejs/kit';
import { redirect_to_canonical } from '#lib/server/canonical.ts';
import { api } from '#lib/server/index.ts';
import {
	get_new_event_url,
	get_url_name,
	get_workload_url,
} from '#lib/urls.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url }) => {
	const customer = await api.find_customer(params.customer);
	if (!customer) error(404);
	const workload = await api.find_workload(customer.id, params.workload);
	if (!workload) error(404);
	redirect_to_canonical(url, get_workload_url(customer, workload));

	const [stage_history, events, choices, participants] = await Promise.all([
		api.get_stage_history(workload.id),
		api.list_events({ type: 'workload', id: workload.id }),
		api.list_choices(),
		api.list_participants(),
	]);
	const last_stage = stage_history?.at(-1);
	return {
		customer,
		workload,
		stage_since:
			last_stage && !last_stage.left_at ? last_stage.entered_at : null,
		events,
		choices,
		participants,
		added: url.searchParams.get('added'),
		add_event_url: get_new_event_url({
			customer: get_url_name(customer),
			workload: get_url_name(workload),
		}),
	};
};
