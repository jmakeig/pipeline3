import type { Pool } from 'pg';
import { is_id, to_label } from '../api/labels.ts';
import type {
	Customer,
	NewEvent,
	NewParticipant,
	Participant,
	PipelineApi,
	StageDuration,
	StageOccurrence,
	Status,
	Workload,
} from '../api/pipeline_api.ts';
import { validate_new_participant } from '../api/validation.ts';
import { create_event } from './create_event.ts';
import { in_transaction, with_client } from './database.ts';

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
						input.name.trim(),
					],
				);
				return { ok: true, value: rows[0]! };
			});
		},

		list_participants: () =>
			query<Participant>(
				`select participant as id, email, label, name
					from pipeline.participant order by lower(name), label`,
			),

		create_event: (input: NewEvent) => create_event(pool, input),

		get_customer,

		get_workload,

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
