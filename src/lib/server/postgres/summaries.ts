import type { PoolClient } from 'pg';
import { is_id } from '../api/labels.ts';
import type { SavedEvent, WorkloadSummary } from '../api/pipeline_api.ts';

/** The summaries of these workloads, in the same order as the IDs */
export async function get_workload_summaries(
	client: PoolClient,
	ids: string[],
): Promise<WorkloadSummary[]> {
	if (ids.length === 0) return [];
	const { rows } = await client.query<WorkloadSummary>(
		`select
				w.workload as id,
				json_build_object('id', c.customer, 'name', c.name, 'label', c.label) as customer,
				w.name,
				w.label,
				w.stage,
				array(
					select p.name from pipeline.participant p
					where p.participant = any (w.owners) order by lower(p.name)
				) as owners,
				(
					select min(e.valid_time) from pipeline.workload_event e where e.workload = w.workload
				) as started_at,
				(
					select e.comment from pipeline.workload_event e
					where e.workload = w.workload and e.comment is not null
					order by e.valid_time desc, e.system_time desc, e.workload_event desc
					limit 1
				) as latest_comment
			from pipeline.workload_current w
			join pipeline.customer c using (customer)
			where w.workload = any ($1)
			order by array_position($1, w.workload)`,
		[ids],
	);
	return rows;
}

export async function list_workloads(
	client: PoolClient,
	customer_id: string,
): Promise<WorkloadSummary[]> {
	if (!is_id(customer_id)) return [];
	const { rows } = await client.query<{ id: string }>(
		`select workload as id from pipeline.workload_event
			where customer = $1 group by workload order by max(valid_time) desc, workload`,
		[customer_id],
	);
	return get_workload_summaries(
		client,
		rows.map(({ id }) => id),
	);
}

export async function get_event(
	client: PoolClient,
	id: string,
): Promise<SavedEvent | undefined> {
	if (!is_id(id)) return undefined;
	const { rows } = await client.query<
		Omit<SavedEvent, 'workload'> & { workload: string | null }
	>(
		`select
				e.id,
				json_build_object('id', c.customer, 'name', c.name, 'label', c.label) as customer,
				e.workload,
				json_build_object('id', p.participant, 'email', p.email, 'label', p.label, 'name', p.name)
					as author,
				e.comment, e.valid_time, e.system_time, e.time_zone
			from (
				select customer_event as id, customer, null::uuid as workload,
					author, comment, valid_time, system_time, time_zone
				from pipeline.customer_event where customer_event = $1
				union all
				select workload_event, customer, workload,
					author, comment, valid_time, system_time, time_zone
				from pipeline.workload_event where workload_event = $1
			) e
			join pipeline.customer c using (customer)
			join pipeline.participant p on p.participant = e.author`,
		[id],
	);
	const [event] = rows;
	if (!event) return undefined;
	const [workload] = event.workload
		? await get_workload_summaries(client, [event.workload])
		: [];
	return { ...event, workload: workload ?? null };
}
