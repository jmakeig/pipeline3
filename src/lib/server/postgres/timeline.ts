import type { PoolClient } from 'pg';
import { is_id } from '../api/labels.ts';
import type { TimelineEvent } from '../api/pipeline_api.ts';
import { attributes, type Entity } from './attributes.ts';

export async function list_events(
	client: PoolClient,
	entity: Entity,
	id: string,
): Promise<TimelineEvent[]> {
	if (!is_id(id)) return [];
	const event_id = `${entity}_event`;
	const members = (column: string, is_member: boolean) =>
		`coalesce(jsonb_agg(${column} order by ${column}) filter (where is_member = ${is_member}), '[]')`;
	const sets = attributes[entity].sets.map(
		({ attribute, table, column }) =>
			`'${attribute}', (
				select jsonb_build_object('add', ${members(column, true)}, 'remove', ${members(column, false)})
				from pipeline.${table} s where s.${event_id} = e.${event_id}
				having count(*) > 0
			)`,
	);
	const { rows } = await client.query<TimelineEvent>(
		`select
				e.${event_id} as id,
				json_build_object('id', p.participant, 'email', p.email, 'label', p.label, 'name', p.name)
					as author,
				e.is_system, e.comment, e.valid_time, e.system_time, e.time_zone,
				-- A null in the first part means that the attribute was cleared.
				coalesce(
					(select jsonb_object_agg(a, to_jsonb(e) -> a) from unnest(e.set_attributes) a), '{}'
				) || jsonb_strip_nulls(jsonb_build_object(${sets.join(', ')})) as changes
			from pipeline.${event_id} e
			join pipeline.participant p on p.participant = e.author
			where e.${entity} = $1
			order by e.valid_time desc, e.system_time desc, e.${event_id} desc`,
		[id],
	);
	return rows;
}
