import type { PoolClient } from 'pg';
import { get_day } from '../../format.ts';
import { is_id } from '../api/labels.ts';
import type {
	PrioritizedWorkload,
	PriorityQuery,
} from '../api/pipeline_api.ts';
import {
	is_finished,
	prioritize,
	type PriorityCandidate,
} from '../api/prioritize.ts';
import { get_workload_summaries } from './summaries.ts';

export async function list_priorities(
	client: PoolClient,
	{ participant, time_zone, include_finished = false }: PriorityQuery,
): Promise<PrioritizedWorkload[]> {
	const { rows } = await client.query<
		Omit<PriorityCandidate, 'workload'> & { id: string }
	>(
		`select
				w.workload as id,
				coalesce(s.is_active, true) as is_active,
				o.entered_at as stage_since,
				w.size::float8,
				w.close_date::text,
				case
					when $1::uuid = any (w.owners) then 'owner'
					when $1::uuid = any (w.collaborators) then 'collaborator'
				end as role
			from pipeline.workload_current w
			join pipeline.customer c using (customer)
			left join pipeline.stage s using (stage)
			left join pipeline.stage_occurrence_current o
				on o.workload = w.workload and o.left_at is null
			-- The order of those with the same score
			order by c.name collate "unicode", w.name collate "unicode" nulls last, w.workload`,
		[is_id(participant) ? participant : null],
	);
	const { rows: stages } = await client.query<{ final_stage: number }>(
		'select max(stage) as final_stage from pipeline.stage where is_active',
	);
	const summaries = await get_workload_summaries(
		client,
		rows.map(({ id }) => id),
	);

	const now = new Date();
	const context = {
		now,
		today: get_day(now, time_zone),
		final_stage: stages[0]!.final_stage,
	};
	const candidates = rows.map((row, index) => ({
		...row,
		workload: summaries[index]!,
	}));
	return prioritize(
		include_finished
			? candidates
			: candidates.filter((candidate) => !is_finished(candidate, context)),
		context,
	);
}
