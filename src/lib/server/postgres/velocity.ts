import type { PoolClient } from 'pg';
import { require_value } from '../../require_value.ts';
import { filter } from '../api/facets.ts';
import type {
	StageDuration,
	VelocityQuery,
	VelocityReport,
} from '../api/pipeline_api.ts';
import { measure_velocity, summarize_durations } from '../api/velocity.ts';
import { load_entities } from './entities.ts';
import { get_workload_summaries } from './summaries.ts';

export async function get_velocity(
	client: PoolClient,
	{ filters, step, compare_by, as_of, time_zone }: VelocityQuery,
): Promise<VelocityReport> {
	// The end of that day, or now if that's earlier. As text, because a JavaScript date is less precise
	// and could leave out an event that was just added.
	const { rows: snapshots } = await client.query<{ at: Date; text: string }>(
		`select at, at::text as text from (
				select least(
					now(),
					($1::date + 1)::timestamp at time zone $2 - interval '1 microsecond'
				) as at
			) x`,
		[as_of ?? null, time_zone],
	);
	const snapshot = snapshots[0]!;

	const { all } = await load_entities(client, snapshot.text);
	const { matches, facets } = filter(
		[...all.values()].filter((entity) => entity.type === 'workload'),
		filters,
	);

	const { rows: durations } = await client.query<
		StageDuration & { workload: string }
	>(
		`select workload, from_stage, to_stage, completed_at,
				(extract(epoch from duration) * 1000)::float8 as milliseconds
			from pipeline.stage_duration_at($1)`,
		[snapshot.text],
	);
	const durations_of = Map.groupBy(durations, ({ workload }) => workload);

	const { rows: stages } = await client.query<{ stage: number }>(
		'select stage from pipeline.stage where is_active order by stage',
	);
	const active_stages = stages.map(({ stage }) => stage);

	const { rows: current } = await client.query<{
		workload: string;
		stage: number;
		milliseconds: number;
	}>(
		`select workload, stage,
				(extract(epoch from $1::timestamptz - entered_at) * 1000)::float8 as milliseconds
			from pipeline.stage_occurrence_at($1)
			where left_at is null and stage = any ($2)
			order by milliseconds desc, workload`,
		[snapshot.text, active_stages.slice(0, -1)],
	);
	const matching_ids = new Set(matches.map(({ workload }) => workload.id));
	const in_progress = current.filter(({ workload }) =>
		matching_ids.has(workload),
	);
	const summaries = new Map(
		(
			await get_workload_summaries(
				client,
				in_progress.map(({ workload }) => workload),
			)
		).map((summary) => [summary.id, summary]),
	);

	return {
		...measure_velocity(
			matches.map(({ workload, values }) => ({
				values,
				durations: durations_of.get(workload.id) ?? [],
			})),
			{ active_stages, step, compare_by, as_of: snapshot.at, time_zone },
		),
		in_progress: active_stages.slice(0, -1).flatMap((stage) => {
			const workloads = in_progress
				.filter((each) => each.stage === stage)
				.map(({ workload, milliseconds }) => ({
					workload: require_value(
						summaries.get(workload),
						`workload ${workload}`,
					),
					milliseconds,
				}));
			return workloads.length > 0
				? [
						{
							stage,
							workloads,
							...summarize_durations(
								workloads.map(({ milliseconds }) => milliseconds),
							),
						},
					]
				: [];
		}),
		total: matches.length,
		facets,
	};
}
