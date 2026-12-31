import { error, fail, redirect } from '@sveltejs/kit';
import type { Suggestion } from '#lib/server/api/pipeline_api.ts';
import { validate_new_event } from '#lib/server/api/validation.ts';
import {
	get_form_values,
	parse_event_form,
	type EventTarget,
} from '#lib/server/forms/event_form.ts';
import { api } from '#lib/server/index.ts';
import {
	get_time_zone,
	time_zone_cookie,
	time_zone_cookie_max_age,
} from '#lib/time_zone.ts';
import type { Actions, PageServerLoad } from './$types';

// What the event is about is in the URL, so each step is an ordinary link or search form. Nothing is
// saved until the last step:
//
// /events/new                                        Find a customer or workload
// /events/new?customer=acme-corp                     Choose one of its workloads, or a new one
// /events/new?customer=acme-corp&workload=fraud      The event form for an existing workload
// /events/new?customer=acme-corp&new_workload=Fraud  … a new workload, whose name can be empty
// /events/new?customer=acme-corp&about=customer      … only the customer
// /events/new?new_customer=Acme                      … a new customer

async function get_target(params: URLSearchParams) {
	const new_customer = params.get('new_customer');
	if (new_customer !== null) {
		return {
			customer: null,
			workload: null,
			is_about_workload: true,
			new_name: new_customer.trim(),
		};
	}

	const customer_ref = params.get('customer');
	if (!customer_ref) return null;
	const customer = await api.find_customer(customer_ref);
	if (!customer) error(404);

	const workload_ref = params.get('workload');
	const workload = workload_ref
		? await api.find_workload(customer.id, workload_ref)
		: null;
	if (workload === undefined) error(404);

	const new_workload = params.get('new_workload');
	const is_about_workload = workload !== null || new_workload !== null;
	return {
		customer,
		workload,
		is_about_workload,
		is_chosen: is_about_workload || params.get('about') === 'customer',
		new_name: new_workload?.trim() ?? '',
	};
}

/** Existing names that could be mistaken for a new one, to help avoid duplicates */
function find_similar(
	type: Suggestion['type'],
	name: string,
	customer_id: string | null,
): Promise<Suggestion[]> {
	return api.suggest({
		text: name,
		types: [type],
		similar_names: { customer_id },
	});
}

export const load: PageServerLoad = async ({ url, cookies }) => {
	const target = await get_target(url.searchParams);
	if (!target) {
		const text = url.searchParams.get('q')?.trim() ?? '';
		return {
			step: 'find' as const,
			text,
			suggestions: await api.suggest({ text, types: ['workload', 'customer'] }),
		};
	}

	const { customer, workload, is_about_workload, new_name } = target;
	if (customer && !target.is_chosen) {
		return {
			step: 'choose_workload' as const,
			customer,
			workloads: await api.list_workloads(customer.id),
		};
	}

	const is_new = customer === null || (is_about_workload && !workload);
	const [choices, participants, similar, workloads] = await Promise.all([
		api.list_choices(),
		api.list_participants(),
		is_new
			? find_similar(
					customer ? 'workload' : 'customer',
					new_name,
					customer?.id ?? null,
				)
			: [],
		customer && workload ? api.list_workloads(customer.id) : [],
	]);
	return {
		step: 'form' as const,
		customer,
		workload,
		workload_summary: workloads.find(({ id }) => id === workload?.id) ?? null,
		is_about_workload,
		new_name,
		similar,
		choices,
		participants,
		// Null if it isn't known yet
		form_time_zone: get_time_zone(cookies),
		time_zones: [...new Set(['UTC', ...Intl.supportedValuesOf('timeZone')])],
	};
};

export const actions: Actions = {
	default: async ({ request, url, locals, cookies }) => {
		const found = await get_target(url.searchParams);
		if (!found || (found.customer && !found.is_chosen)) error(400);
		const target: EventTarget = {
			customer: found.customer?.id ?? null,
			workload: found.workload?.id ?? null,
			is_about_workload: found.is_about_workload,
		};

		const values = get_form_values(await request.formData());
		// The hook only lets signed-in participants get this far.
		const { input, issues } = parse_event_form(values, target, {
			author: locals.participant!.id,
			locale: locals.locale,
		});
		if (issues.length > 0) {
			// Nothing can be saved, but this way all of the problems show up at once.
			return fail(400, {
				issues: [...issues, ...validate_new_event(input)],
				values,
			});
		}
		const result = await api.create_event(input);
		if (!result.ok) return fail(400, { issues: result.issues, values });

		cookies.set(time_zone_cookie, input.time_zone, {
			path: '/',
			maxAge: time_zone_cookie_max_age,
			httpOnly: false,
		});
		const { workload_event_id, customer_event_id } = result.value;
		redirect(303, `/events/${workload_event_id ?? customer_event_id}?added`);
	},
};
