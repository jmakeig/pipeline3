import type { Pool, PoolClient } from 'pg';
import { is_id, to_label } from '../api/labels.ts';
import type {
	CreatedEvent,
	CustomerChanges,
	NewCustomer,
	NewEvent,
	NewWorkload,
	SetChange,
	WorkloadChanges,
} from '../api/pipeline_api.ts';
import type { Issue, Result } from '../api/result.ts';
import { validate_new_event } from '../api/validation.ts';
import { in_transaction } from './database.ts';
import { future_issue, resolve_valid_time } from './valid_time.ts';

type Entity = 'customer' | 'workload';
type Changes = Omit<CustomerChanges & WorkloadChanges, 'name' | 'label'> & {
	name?: string | null;
	label?: string | null;
};

interface Attributes {
	/** Stored in a column of the event */
	single: (keyof Changes)[];
	/** Stored in a separate table for each set, named after the event and the item */
	sets: { attribute: keyof Changes; table: string; column: string }[];
	/** Values that must be in a reference data table, which has the same name as its key */
	reference: Partial<Record<keyof Changes, string>>;
}

const attributes: Record<Entity, Attributes> = {
	customer: {
		single: [
			'name',
			'label',
			'segment',
			'region',
			'industry',
			'lifetime_value',
		],
		sets: [
			{
				attribute: 'cohorts',
				table: 'customer_event_cohort',
				column: 'cohort',
			},
			{
				attribute: 'owners',
				table: 'customer_event_owner',
				column: 'participant',
			},
			{
				attribute: 'collaborators',
				table: 'customer_event_collaborator',
				column: 'participant',
			},
		],
		reference: {
			segment: 'segment',
			region: 'region',
			industry: 'industry',
			cohorts: 'cohort',
		},
	},
	workload: {
		single: ['name', 'label', 'stage', 'size', 'close_date'],
		sets: [
			{
				attribute: 'competitors',
				table: 'workload_event_competitor',
				column: 'competitor',
			},
			{
				attribute: 'source_environments',
				table: 'workload_event_source_environment',
				column: 'source_environment',
			},
			{
				attribute: 'owners',
				table: 'workload_event_owner',
				column: 'participant',
			},
			{
				attribute: 'collaborators',
				table: 'workload_event_collaborator',
				column: 'participant',
			},
		],
		reference: {
			stage: 'stage',
			competitors: 'competitor',
			source_environments: 'source_environment',
		},
	},
};

/** What every event created by the same action has in common */
interface EventDetails {
	author: string;
	time_zone: string;
	// Kept as text, because a JavaScript date would lose the microseconds
	valid_time: string;
	system_time: string;
}

export async function create_event(
	pool: Pool,
	input: NewEvent,
): Promise<Result<CreatedEvent, NewEvent>> {
	const issues = validate_new_event(input);
	if (issues.length > 0) return { ok: false, issues, input };

	return in_transaction(
		pool,
		input,
		constraint_issues(input),
		async (client) => {
			const { customer, workload } = input;

			// Locking the customer means that its events are recorded one at a time. Taking the system
			// time only after that keeps it in the same order as the events.
			if ('id' in customer && !(await lock_customer(client, customer.id))) {
				issues.push({
					field: 'customer',
					message: 'Choose an existing customer',
				});
			} else if (
				workload &&
				'id' in workload &&
				'id' in customer &&
				!(await has_workload(client, customer.id, workload.id))
			) {
				issues.push({
					field: 'workload',
					message: 'Choose an existing workload of this customer',
				});
			}
			// Everything after this depends on the customer and workload.
			if (issues.length > 0) return { ok: false, issues, input };
			issues.push(...(await check_choices(client, input)));

			const { rows } = await client.query<{ now: string }>(
				`select date_trunc('milliseconds', clock_timestamp())::text as now`,
			);
			const system_time = rows[0]!.now;
			const valid_time = await resolve_valid_time(client, {
				valid_time: input.valid_time,
				time_zone: input.time_zone,
				system_time,
				timeline:
					workload && 'id' in workload
						? { entity: 'workload', id: workload.id }
						: workload === null && 'id' in customer
							? { entity: 'customer', id: customer.id }
							: null,
			});
			if (typeof valid_time !== 'string') issues.push(valid_time);

			const customer_changes: CustomerChanges = { ...input.customer_changes };
			const workload_changes: WorkloadChanges = { ...input.workload_changes };
			if (workload && 'id' in workload) {
				issues.push(
					...(await complete_label(client, workload.id, workload_changes)),
				);
			}
			if (issues.length > 0 || typeof valid_time !== 'string') {
				return { ok: false, issues, input };
			}

			// The input is valid, so start saving.
			const details: EventDetails = {
				author: input.author,
				time_zone: input.time_zone,
				valid_time,
				system_time,
			};

			const customer_id =
				'id' in customer
					? customer.id
					: await create_entity(client, 'customer', details, customer.new);
			let workload_id: string | null = null;
			if (workload && 'id' in workload) {
				workload_id = workload.id;
			} else if (workload || 'new' in customer) {
				workload_id = await create_entity(
					client,
					'workload',
					details,
					workload?.new ?? { name: null },
					customer_id,
				);
			}

			if (input.add_author_as_collaborator) {
				const changes = workload ? workload_changes : customer_changes;
				changes.collaborators = {
					...changes.collaborators,
					add: [...(changes.collaborators?.add ?? []), input.author],
				};
			}

			let customer_event_id: string | null = null;
			let workload_event_id: string | null = null;
			if (!workload || has_changes(customer_changes)) {
				customer_event_id = await insert_event(client, 'customer', details, {
					customer_id,
					comment: input.comment.trim(),
					changes: customer_changes,
				});
				await update_stored_name(
					client,
					'customer',
					customer_id,
					customer_changes,
				);
			}
			if (workload && workload_id) {
				workload_event_id = await insert_event(client, 'workload', details, {
					customer_id,
					workload_id,
					comment: input.comment.trim(),
					changes: workload_changes,
				});
				await update_stored_name(
					client,
					'workload',
					workload_id,
					workload_changes,
				);
			}

			return {
				ok: true,
				value: {
					...input,
					comment: input.comment.trim(),
					customer_id,
					workload_id,
					customer_event_id,
					workload_event_id,
					valid_time: new Date(valid_time),
					system_time: new Date(system_time),
				},
			};
		},
	);
}

/** The constraints that someone using the app can break, and what to tell them */
function constraint_issues(input: NewEvent): Record<string, Issue> {
	const { customer, workload } = input;
	const taken = (
		entity: Entity,
		field: string,
		values: { label?: string } | undefined,
	): Record<string, Issue> => {
		const name_issue = {
			field: `${field}.name`,
			message: `Another ${entity} already has this name, or one that’s very similar`,
		};
		return {
			[`${entity}_name_unique`]: name_issue,
			// If the label was made from the name, the name is what has to change.
			[`${entity}_label_unique`]:
				values?.label === undefined
					? name_issue
					: {
							field: `${field}.label`,
							message: `Another ${entity} already has this label`,
						},
		};
	};
	return {
		...('new' in customer
			? taken('customer', 'customer', customer.new)
			: taken('customer', 'customer_changes', input.customer_changes)),
		...(workload && 'new' in workload
			? taken('workload', 'workload', workload.new)
			: taken('workload', 'workload_changes', input.workload_changes)),
		customer_event_not_in_future: future_issue,
		workload_event_not_in_future: future_issue,
	};
}

/** Returns whether the customer exists. */
async function lock_customer(client: PoolClient, id: string): Promise<boolean> {
	const { rowCount } = is_id(id)
		? await client.query(
				'select from pipeline.customer where customer = $1 for update',
				[id],
			)
		: { rowCount: 0 };
	return Boolean(rowCount);
}

async function has_workload(
	client: PoolClient,
	customer_id: string,
	id: string,
): Promise<boolean> {
	const { rowCount } = is_id(id)
		? await client.query(
				'select from pipeline.workload where customer = $1 and workload = $2',
				[customer_id, id],
			)
		: { rowCount: 0 };
	return Boolean(rowCount);
}

/** Checks that everything chosen from a list exists and, unless it's being removed, isn't retired. */
async function check_choices(
	client: PoolClient,
	input: NewEvent,
): Promise<Issue[]> {
	const issues: Issue[] = [];
	const check = async (
		field: string,
		table: string,
		values: (string | number)[],
		where = 'true',
	) => {
		const unique_values = [...new Set(values.map(String))];
		if (unique_values.length === 0) return;
		const { rowCount } = await client.query(
			`select from pipeline.${table} where ${table}::text = any ($1) and ${where}`,
			[unique_values],
		);
		if (rowCount !== unique_values.length) {
			issues.push({ field, message: 'Choose a value from the list' });
		}
	};

	await check('author', 'participant', [input.author]);
	for (const entity of ['customer', 'workload'] as const) {
		const changes: Changes = input[`${entity}_changes`] ?? {};
		for (const [attribute, value] of Object.entries(changes)) {
			const field = `${entity}_changes.${attribute}`;
			const table =
				attributes[entity].reference[attribute as keyof Changes] ??
				(['owners', 'collaborators'].includes(attribute)
					? 'participant'
					: undefined);
			if (!table || value === null || value === undefined) continue;
			const { add, remove }: SetChange =
				typeof value === 'object' ? value : { add: [String(value)] };
			await check(
				field,
				table,
				add ?? [],
				table === 'participant' ? 'true' : 'not is_retired',
			);
			await check(field, table, remove ?? []);
		}
	}
	return issues;
}

/** Creates a customer or workload, along with a system event that sets its name and owner. */
async function create_entity(
	client: PoolClient,
	entity: Entity,
	details: EventDetails,
	{ name, label }: NewCustomer | NewWorkload,
	customer_id?: string,
): Promise<string> {
	const named = name && { name: name.trim(), label: label ?? to_label(name) };
	const { rows } = await client.query<{ id: string }>(
		entity === 'customer'
			? `insert into pipeline.customer (name, label, created_at) values ($1, $2, $3)
				returning customer as id`
			: `insert into pipeline.workload (name, label, created_at, customer) values ($1, $2, $3, $4)
				returning workload as id`,
		[
			named ? named.name : null,
			named ? named.label : null,
			details.system_time,
			...(entity === 'workload' ? [customer_id] : []),
		],
	);
	const { id } = rows[0]!;
	await insert_event(client, entity, details, {
		customer_id: customer_id ?? id,
		workload_id: entity === 'workload' ? id : undefined,
		comment: null,
		changes: { ...named, owners: { add: [details.author] } },
	});
	return id;
}

function has_changes(changes: Changes): boolean {
	return Object.values(changes).some((value) =>
		value !== null && typeof value === 'object'
			? (value.add?.length ?? 0) + (value.remove?.length ?? 0) > 0
			: value !== undefined,
	);
}

/** An event without a comment is a system event. */
async function insert_event(
	client: PoolClient,
	entity: Entity,
	details: EventDetails,
	event: {
		customer_id: string;
		workload_id?: string;
		comment: string | null;
		changes: Changes;
	},
): Promise<string> {
	const { changes } = event;
	const { single, sets } = attributes[entity];
	const set_attributes = single.filter(
		(attribute) => changes[attribute] !== undefined,
	);
	const values: Record<string, unknown> = {
		customer: event.customer_id,
		...(entity === 'workload' && { workload: event.workload_id }),
		...details,
		is_system: event.comment === null,
		comment: event.comment,
		set_attributes,
	};
	for (const attribute of set_attributes) {
		const value = changes[attribute];
		values[attribute] = typeof value === 'string' ? value.trim() : value;
	}

	// The names of tables and columns all come from this file, never from the input.
	const columns = Object.keys(values);
	const { rows } = await client.query<{ id: string }>(
		`insert into pipeline.${entity}_event (${columns.join(', ')})
			values (${columns.map((_, index) => `$${index + 1}`).join(', ')})
			returning ${entity}_event as id`,
		Object.values(values),
	);
	const { id } = rows[0]!;

	for (const { attribute, table, column } of sets) {
		const { add = [], remove = [] } = (changes[attribute] ?? {}) as SetChange;
		for (const [members, is_member] of [
			[add, true],
			[remove, false],
		] as const) {
			if (members.length === 0) continue;
			await client.query(
				`insert into pipeline.${table} (${entity}_event, ${column}, is_member)
					select $1, unnest($2::${column === 'participant' ? 'uuid' : 'text'}[]), $3`,
				[id, [...new Set(members)], is_member],
			);
		}
	}
	return id;
}

/** Clearing a workload's name clears its label. Giving it its first name also gives it a label. */
async function complete_label(
	client: PoolClient,
	workload_id: string,
	changes: Changes,
): Promise<Issue[]> {
	if (changes.name === null) {
		changes.label = null;
	} else if (changes.label === undefined && changes.name !== undefined) {
		const { rows } = await client.query<{ label: string | null }>(
			'select label from pipeline.workload where workload = $1',
			[workload_id],
		);
		if (rows[0]?.label) return [];
		const label = to_label(changes.name);
		if (!label) {
			return [
				{
					field: 'workload_changes.label',
					message: 'Enter a label, because one can’t be made from this name',
				},
			];
		}
		changes.label = label;
	}
	return [];
}

/**
 * Copies the current name and label to the customer or workload, where they must be unique. They come
 * from the view, because this event might not be the latest one to set them.
 */
async function update_stored_name(
	client: PoolClient,
	entity: Entity,
	id: string,
	changes: Changes,
): Promise<void> {
	if (changes.name === undefined && changes.label === undefined) return;
	await client.query(
		`update pipeline.${entity} x set name = c.name, label = c.label
			from pipeline.${entity}_current c
			where c.${entity} = x.${entity} and x.${entity} = $1`,
		[id],
	);
}
