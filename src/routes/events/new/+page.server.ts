import { error, fail, redirect } from '@sveltejs/kit';
import { require_value } from '#lib/require_value.ts';
import { accumulate } from '#lib/server/api/accumulate.ts';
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
import { list_time_zones } from '#lib/server/time_zones.ts';
import type { SimilarSuggestions } from '#lib/suggestions.ts';
import { get_event_page_url } from '#lib/urls.ts';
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
//
// For an existing customer or workload, these place the event among the earlier ones, and the form
// starts with the values from back then:
//
// …&before=<event ID>                                Right before that event, on the same day
// …&same_as=<event ID>                               At the same time as that event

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

type Target = NonNullable<Awaited<ReturnType<typeof get_target>>>;

/** Existing names that could be mistaken for a new one, to help avoid duplicates */
async function find_similar(
	{ customer, workload, is_about_workload }: Target,
	name: string,
): Promise<SimilarSuggestions> {
	const is_new = customer === null || (is_about_workload && !workload);
	return {
		name,
		suggestions: is_new
			? await api.suggest({
					text: name,
					types: [customer ? 'workload' : 'customer'],
					similar_names: { customer_id: customer?.id ?? null },
				})
			: [],
	};
}

/** The existing events, and which of them the new event is placed at */
async function get_placement(
	params: URLSearchParams,
	entity: Parameters<typeof api.list_events>[0] | null,
) {
	const events = entity ? await api.list_events(entity) : [];
	const before = params.get('before');
	const same_as = params.get('same_as');
	const index = events.findIndex(({ id }) => id === (same_as ?? before));
	if (index < 0) {
		if (before || same_as) error(404);
		return { events, before: null, same_as: null, values: null };
	}
	return {
		events,
		before: same_as ? null : events[index]!,
		same_as: same_as ? events[index]! : null,
		values: accumulate(events.slice(same_as ? index : index + 1)),
	};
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

	const [choices, participants, similar, workloads, placement] =
		await Promise.all([
			api.list_choices(),
			api.list_participants(),
			find_similar(target, new_name),
			customer && workload ? api.list_workloads(customer.id) : [],
			get_placement(
				url.searchParams,
				workload
					? { type: 'workload', id: workload.id }
					: customer && !is_about_workload
						? { type: 'customer', id: customer.id }
						: null,
			),
		]);
	const { events, before, same_as, values } = placement;
	return {
		step: 'form' as const,
		customer:
			customer && values && !workload
				? {
						...customer,
						...values,
						// A customer always has these, even before it was created here.
						name: values.name ?? customer.name,
						label: values.label ?? customer.label,
					}
				: customer,
		workload: workload && values ? { ...workload, ...values } : workload,
		before,
		same_as,
		events: events.map(({ id, comment, valid_time }) => ({
			id,
			comment,
			valid_time,
		})),
		workload_summary: workloads.find(({ id }) => id === workload?.id) ?? null,
		is_about_workload,
		new_name,
		similar,
		choices,
		participants,
		// Null if it isn't known yet
		form_time_zone: get_time_zone(cookies),
		time_zones: list_time_zones(),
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
		// The name could be another one than when the form was loaded.
		const [new_name = ''] =
			values[found.customer ? 'workload.name' : 'customer.name'] ?? [];
		if (issues.length > 0) {
			// Nothing can be saved, but this way all of the problems show up at once.
			return fail(400, {
				issues: [...issues, ...validate_new_event(input)],
				values,
				similar: await find_similar(found, new_name),
			});
		}
		const result = await api.create_event(input);
		if (!result.ok) {
			return fail(400, {
				issues: result.issues,
				values,
				similar: await find_similar(found, new_name),
			});
		}

		cookies.set(time_zone_cookie, input.time_zone, {
			path: '/',
			maxAge: time_zone_cookie_max_age,
			httpOnly: false,
		});
		const { workload_event_id, customer_event_id } = result.value;
		const event_id = require_value(
			workload_event_id ?? customer_event_id,
			'ID of the new event',
		);
		const event = require_value(
			await api.get_event(event_id),
			`event ${event_id}`,
		);
		redirect(303, `${get_event_page_url(event)}?added=${event_id}`);
	},
};
