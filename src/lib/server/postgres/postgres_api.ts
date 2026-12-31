import type { Pool } from 'pg';
import { is_id, to_label } from '../api/labels.ts';
import type {
	Choice,
	Customer,
	NewEvent,
	NewParticipant,
	Participant,
	PipelineApi,
	StageChoice,
	StageDuration,
	StageOccurrence,
	Status,
	Workload,
} from '../api/pipeline_api.ts';
import { clean_text } from '../api/text.ts';
import { validate_new_participant } from '../api/validation.ts';
import { create_event } from './create_event.ts';
import { in_transaction, with_client } from './database.ts';
import { list_priorities } from './priorities.ts';
import { get_event, get_participation, list_workloads } from './summaries.ts';
import { search } from './search.ts';
import { suggest } from './suggest.ts';
import { list_events } from './timeline.ts';
import { get_velocity } from './velocity.ts';

export function create_postgres_api(pool: Pool): PipelineApi {
	async function query<Row extends object>(
		sql: string,
		values: unknown[] = [],
	): Promise<Row[]> {
		const { rows } = await with_client(pool, (client) =>
			client.query<Row>(sql, values),
		);
		return rows;
	}

	async function get_customer(
		id: string,
		snapshot?: Date,
	): Promise<Customer | undefined> {
		const [customer] = is_id(id)
			? await query<Customer>(
					`select customer as id, name, label, segment, region, industry,
							lifetime_value::float8, cohorts, owners::text[], collaborators::text[], created_at
						from pipeline.customer_at($2) where customer = $1`,
					[id, snapshot ?? 'infinity'],
				)
			: [];
		return customer;
	}

	async function get_workload(
		id: string,
		snapshot?: Date,
	): Promise<Workload | undefined> {
		const [workload] = is_id(id)
			? await query<Workload>(
					`select workload as id, customer as customer_id, name, label, stage, size::float8,
							close_date::text, competitors, source_environments, owners::text[],
							collaborators::text[], created_at
						from pipeline.workload_at($2) where workload = $1`,
					[id, snapshot ?? 'infinity'],
				)
			: [];
		return workload;
	}

	return {
		async get_status() {
			const [status] = await query<Status>(
				'select max(schema_change) as schema_version from public.schema_change',
			);
			return status ?? { schema_version: null };
		},

		async create_participant(input: NewParticipant) {
			const issues = validate_new_participant(input);
			if (issues.length > 0) return { ok: false, issues, input };
			const taken = (field: string) => ({
				field,
				message: `Another participant already has this ${field}`,
			});
			const constraint_issues = {
				participant_email_unique: taken('email'),
				participant_label_unique: taken('label'),
			};
			return in_transaction(pool, input, constraint_issues, async (client) => {
				const email = input.email.trim().toLowerCase();
				const { rows } = await client.query<Participant>(
					`insert into pipeline.participant (email, label, name) values ($1, $2, $3)
						returning participant as id, email, label, name`,
					[
						email,
						input.label ?? to_label(email.split('@')[0]!),
						clean_text(input.name),
					],
				);
				return { ok: true, value: rows[0]! };
			});
		},

		list_participants: () =>
			query<Participant>(
				`select participant as id, email, label, name
					from pipeline.participant order by name collate "unicode", label`,
			),

		create_event: (input: NewEvent) => create_event(pool, input),

		get_customer,

		get_workload,

		async find_customer(label_or_id) {
			if (is_id(label_or_id)) return get_customer(label_or_id);
			// The current label comes first, then whoever used it last.
			const [row] = await query<{ id: string }>(
				`select customer as id from (
						select customer, null::timestamptz as valid_time, null::timestamptz as system_time
						from pipeline.customer where label = $1
						union all
						select customer, valid_time, system_time
						from pipeline.customer_event where label = $1
					) x
					order by valid_time desc nulls first, system_time desc limit 1`,
				[label_or_id],
			);
			return row && get_customer(row.id);
		},

		async find_workload(customer_id, label_or_id) {
			if (is_id(label_or_id)) {
				const workload = await get_workload(label_or_id);
				return workload?.customer_id === customer_id ? workload : undefined;
			}
			const [row] = await query<{ id: string }>(
				`select workload as id from (
						select workload, null::timestamptz as valid_time, null::timestamptz as system_time
						from pipeline.workload where customer = $1 and label = $2
						union all
						select workload, valid_time, system_time
						from pipeline.workload_event where customer = $1 and label = $2
					) x
					order by valid_time desc nulls first, system_time desc limit 1`,
				[customer_id, label_or_id],
			);
			return row && get_workload(row.id);
		},

		async find_participant(label_or_id) {
			const [participant] = await query<Participant>(
				`select participant as id, email, label, name from pipeline.participant
					where ${is_id(label_or_id) ? 'participant' : 'label'} = $1`,
				[label_or_id],
			);
			return participant;
		},

		get_participation: (participant_id) =>
			with_client(pool, (client) => get_participation(client, participant_id)),

		list_events: ({ type, id }) =>
			with_client(pool, (client) => list_events(client, type, id)),

		get_event: (id) => with_client(pool, (client) => get_event(client, id)),

		list_workloads: (customer_id) =>
			with_client(pool, (client) => list_workloads(client, customer_id)),

		list_priorities: (priority_query) =>
			with_client(pool, (client) => list_priorities(client, priority_query)),

		suggest: (suggestion_query) =>
			with_client(pool, (client) => suggest(client, suggestion_query)),

		search: (search_query) =>
			with_client(pool, (client) => search(client, search_query)),

		get_velocity: (velocity_query) =>
			with_client(pool, (client) => get_velocity(client, velocity_query)),

		async list_choices() {
			const list = (table: string) =>
				query<Choice>(
					`select ${table} as id, name, is_retired from pipeline.${table} order by name collate "unicode"`,
				);
			const [
				stages,
				segments,
				regions,
				industries,
				cohorts,
				competitors,
				source_environments,
			] = await Promise.all([
				query<StageChoice>(
					'select stage as id, name, is_active, is_retired from pipeline.stage order by stage',
				),
				list('segment'),
				list('region'),
				list('industry'),
				list('cohort'),
				list('competitor'),
				list('source_environment'),
			]);
			return {
				stages,
				segments,
				regions,
				industries,
				cohorts,
				competitors,
				source_environments,
			};
		},

		async get_stage_history(workload_id, snapshot) {
			if (!(await get_workload(workload_id, snapshot))) return undefined;
			return query<StageOccurrence>(
				`select stage, entered_at, left_at from pipeline.stage_occurrence_at($2)
					where workload = $1 order by entered_at`,
				[workload_id, snapshot ?? 'infinity'],
			);
		},

		async get_stage_durations(workload_id, snapshot) {
			if (!(await get_workload(workload_id, snapshot))) return undefined;
			return query<StageDuration>(
				`select from_stage, to_stage, completed_at,
						(extract(epoch from duration) * 1000)::float8 as milliseconds
					from pipeline.stage_duration_at($2)
					where workload = $1 order by from_stage, to_stage`,
				[workload_id, snapshot ?? 'infinity'],
			);
		},
	};
}
