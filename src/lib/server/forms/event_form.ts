import { format_number, parse_amount } from '../../format.ts';
import type {
	CustomerChanges,
	NewEvent,
	SetChange,
	WorkloadChanges,
} from '../api/pipeline_api.ts';
import type { Issue } from '../api/result.ts';

// The names of the form's fields are the same as the fields of the API's issues, so that each message
// can be shown next to its field.

/** What the event is about. This comes from the URL, not the form. */
export interface EventTarget {
	/** An ID, or null for a new customer */
	customer: string | null;
	/** An ID, or null for a new workload */
	workload: string | null;
	/** For a new customer, the form decides this. */
	is_about_workload: boolean;
}

/** The option of a list that clears the value. An empty option leaves it as it is. */
export const clear_option = '-';

/** Every value of every field as it was entered, to show the form again */
export type FormValues = Record<string, string[]>;

export function get_form_values(form: FormData): FormValues {
	const values: FormValues = {};
	for (const [name, value] of form) {
		if (typeof value === 'string') (values[name] ??= []).push(value);
	}
	return values;
}

/**
 * Turns a submitted form into an event. Only what differs from the original values, which are in hidden
 * fields, counts as a change. The issues are only about what can't be turned into an event at all.
 */
export function parse_event_form(
	values: FormValues,
	target: EventTarget,
	{ author, locale }: { author: string; locale: string },
): { input: NewEvent; issues: Issue[] } {
	const issues: Issue[] = [];
	const get = (name: string): string => values[name]?.[0]?.trim() ?? '';

	/** Undefined if it wasn't changed, or isn't in the form */
	const get_changed_text = (name: string): string | undefined =>
		values[name] && get(name) !== get(`original:${name}`)
			? get(name)
			: undefined;
	const get_changed_text_or_null = (name: string): string | null | undefined =>
		get_changed_text(name) === '' ? null : get_changed_text(name);

	const get_choice = (name: string): string | null | undefined => {
		const choice = get(name);
		return choice === clear_option ? null : choice || undefined;
	};

	const get_amount = (name: string): number | null | undefined => {
		const text = get_changed_text_or_null(name);
		if (typeof text !== 'string') return text;
		const amount = parse_amount(text, locale);
		if (amount === undefined) {
			issues.push({
				field: name,
				message: `Enter an amount, like ${format_number(250_000, locale)} or ${format_number(1.5, locale)}M`,
			});
		}
		// The same amount written differently isn't a change.
		const original = parse_amount(get(`original:${name}`), locale);
		if (amount === original) return undefined;
		return amount;
	};

	const get_set_change = (name: string): SetChange | undefined => {
		const selected = new Set(values[name]);
		const original = new Set(values[`original:${name}`]);
		const add = [...selected.difference(original)];
		const remove = [...original.difference(selected)];
		return add.length + remove.length > 0 ? { add, remove } : undefined;
	};

	const is_about_workload =
		target.customer === null
			? get('about') !== 'customer'
			: target.is_about_workload;

	const customer_changes: CustomerChanges = {
		segment: get_choice('customer_changes.segment'),
		region: get_choice('customer_changes.region'),
		industry: get_choice('customer_changes.industry'),
		lifetime_value: get_amount('customer_changes.lifetime_value'),
		cohorts: get_set_change('customer_changes.cohorts'),
		owners: get_set_change('customer_changes.owners'),
		collaborators: get_set_change('customer_changes.collaborators'),
	};
	if (target.customer !== null) {
		customer_changes.name = get_changed_text('customer_changes.name');
		customer_changes.label = get_changed_text('customer_changes.label');
	}

	let workload_changes: WorkloadChanges | undefined;
	if (is_about_workload) {
		const stage = get_choice('workload_changes.stage');
		workload_changes = {
			stage: typeof stage === 'string' ? Number(stage) : stage,
			size: get_amount('workload_changes.size'),
			close_date: get_changed_text_or_null('workload_changes.close_date'),
			competitors: get_set_change('workload_changes.competitors'),
			source_environments: get_set_change(
				'workload_changes.source_environments',
			),
			owners: get_set_change('workload_changes.owners'),
			collaborators: get_set_change('workload_changes.collaborators'),
		};
		if (target.workload !== null) {
			const name = get_changed_text_or_null('workload_changes.name');
			const label = get_changed_text('workload_changes.label');
			workload_changes.name = name;
			// Clearing the name also clears the label, whatever is still in its field.
			if (name !== null) workload_changes.label = label;
		}
	}

	const date = get('valid_time');
	const before_event = get('before_event') || undefined;
	const same_as_event = get('same_as_event');
	return {
		input: {
			author,
			customer:
				target.customer === null
					? {
							new: {
								name: get('customer.name'),
								label: get('customer.label') || undefined,
							},
						}
					: { id: target.customer },
			workload: !is_about_workload
				? null
				: target.workload === null
					? {
							new: {
								name: get('workload.name') || null,
								label: get('workload.label') || undefined,
							},
						}
					: { id: target.workload },
			comment: get('comment'),
			valid_time: same_as_event
				? { same_as_event }
				: date
					? { date, before_event }
					: undefined,
			time_zone: get('time_zone'),
			customer_changes,
			workload_changes,
			add_author_as_collaborator: get('add_author_as_collaborator') !== '',
		},
		issues,
	};
}
