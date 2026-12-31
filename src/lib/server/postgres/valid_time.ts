import type { PoolClient } from 'pg';
import { is_id } from '../api/labels.ts';
import type { ValidTime } from '../api/pipeline_api.ts';
import type { Issue } from '../api/result.ts';

export const future_issue: Issue = {
	field: 'valid_time',
	message: 'This can’t be in the future',
};

const missing_event_issue: Issue = {
	field: 'valid_time',
	message: 'Choose an event of the same customer or workload',
};

interface Request {
	valid_time: ValidTime | undefined;
	time_zone: string;
	system_time: string;
	/** Whose events the new one is placed among, or null if it's new and has none */
	timeline: { entity: 'customer' | 'workload'; id: string } | null;
}

/** Works out the exact valid time of a new event, or what's wrong with the one requested. */
export async function resolve_valid_time(
	client: PoolClient,
	{ valid_time, time_zone, system_time, timeline }: Request,
): Promise<string | Issue> {
	if (!valid_time) return system_time;
	if ('at' in valid_time) {
		return valid_time.at > new Date(system_time)
			? future_issue
			: valid_time.at.toISOString();
	}

	const find_event = async (event_id: string): Promise<string | undefined> => {
		if (!timeline || !is_id(event_id)) return undefined;
		const { entity, id } = timeline;
		const { rows } = await client.query<{ valid_time: string }>(
			`select valid_time::text from pipeline.${entity}_event
				where ${entity} = $1 and ${entity}_event = $2`,
			[id, event_id],
		);
		return rows[0]?.valid_time;
	};

	if ('same_as_event' in valid_time) {
		return (await find_event(valid_time.same_as_event)) ?? missing_event_issue;
	}

	const { date, before_event } = valid_time;
	const before = before_event ? await find_event(before_event) : undefined;
	if (before_event && !before) return missing_event_issue;
	const { rows } = await client.query<{
		day_start: string;
		day_end: string;
		is_future: boolean;
		is_today: boolean;
		is_before_in_day: boolean | null;
	}>(
		`select
				day_start::text,
				day_end::text,
				day_start > $3::timestamptz as is_future,
				$3::timestamptz >= day_start and $3::timestamptz < day_end as is_today,
				$4::timestamptz >= day_start and $4::timestamptz < day_end as is_before_in_day
			from (
				select
					$1::date::timestamp at time zone $2 as day_start,
					($1::date + 1)::timestamp at time zone $2 as day_end
			) d`,
		[date, time_zone, system_time, before],
	);
	const day = rows[0]!;
	if (day.is_future) return future_issue;
	if (before && !day.is_before_in_day) {
		return {
			field: 'valid_time',
			message: 'Choose an event from the same day',
		};
	}
	if (day.is_today && !before) return system_time;

	const limit = before ?? day.day_end;
	const { rows: previous_rows } = timeline
		? await client.query<{ previous: string | null }>(
				`select max(valid_time)::text as previous from pipeline.${timeline.entity}_event
					where ${timeline.entity} = $1 and valid_time >= $2 and valid_time < $3`,
				[timeline.id, day.day_start, limit],
			)
		: { rows: [] };
	const previous = previous_rows[0]?.previous ?? null;

	// Only the order matters, so the first event of the day is at noon and each one after that is a
	// minute later. If there's less room than that, it goes halfway.
	const { rows: placed } =
		previous || before
			? await client.query<{ valid_time: string }>(
					`select (p + least(interval '1 minute', ($2::timestamptz - p) / 2))::text as valid_time
						from (select $1::timestamptz as p) x`,
					[previous ?? day.day_start, limit],
				)
			: await client.query<{ valid_time: string }>(
					`select ($1::timestamptz + interval '12 hours')::text as valid_time`,
					[day.day_start],
				);
	return placed[0]!.valid_time;
}
