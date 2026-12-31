import type { PoolClient } from 'pg';
import { is_id } from '../api/labels.ts';
import { clean_text } from '../api/text.ts';
import type {
	CustomerSummary,
	Suggestion,
	SuggestionQuery,
} from '../api/pipeline_api.ts';
import { get_workload_summaries } from './summaries.ts';

const max_suggestions = 8;
const max_text_length = 200;

/**
 * How much of what was typed has to be found, from 0 to 1. This is low enough for a typo or two, such
 * as "wharehouse", and high enough to leave out unrelated names.
 */
const min_similarity = 0.5;

export async function suggest(
	client: PoolClient,
	{ text, types, similar_names }: SuggestionQuery,
): Promise<Suggestion[]> {
	const typed = clean_text(text).slice(0, max_text_length);
	if (!typed) return [];
	const customer_id = similar_names?.customer_id ?? null;
	if (customer_id && !is_id(customer_id)) return [];

	// word_similarity finds the words of the first argument in the second. Looking for a duplicate
	// goes both ways, so that "Acme Corporation" finds "Acme".
	const { rows } = await client.query<{
		type: Suggestion['type'];
		id: string;
		customer: CustomerSummary;
		matched_comment: string | null;
	}>(
		`with candidate as (
				select 'customer' as type, c.customer as id, c.customer, c.name,
					array[c.name, c.label] as names
				from pipeline.customer c
				where 'customer' = any ($2)
				union all
				select 'workload', w.workload, w.customer, w.name,
					-- A customer's name also finds its workloads, because some don't have a name.
					case when $4 then array[w.name, w.label]
						else array[w.name, w.label, c.name, concat_ws(' ', c.name, w.name)]
					end
				from pipeline.workload w
				join pipeline.customer c using (customer)
				where 'workload' = any ($2) and ($5::uuid is null or w.customer = $5)
			),
			scored as (
				select k.*, (
					select max(greatest(
						word_similarity($1, n), case when $4 then word_similarity(n, $1) else 0 end
					))
					from unnest(k.names) n
				) as name_score
				from candidate k
			),
			matched as (
				select s.*, s.name_score >= $3 as is_name_match, m.comment, m.valid_time
				from scored s
				left join lateral (
					select e.comment, e.valid_time
					from (
						select comment, valid_time from pipeline.workload_event
						where s.type = 'workload' and workload = s.id
						union all
						select comment, valid_time from pipeline.customer_event
						where s.type = 'customer' and customer = s.id
					) e
					where not $4 and word_similarity($1, e.comment) >= $3
					order by e.valid_time desc
					limit 1
				) m on true
			)
			select m.type, m.id,
				json_build_object('id', c.customer, 'name', c.name, 'label', c.label) as customer,
				case when not coalesce(m.is_name_match, false) then m.comment end as matched_comment
			from matched m
			join pipeline.customer c using (customer)
			where m.is_name_match or m.comment is not null
			order by
				coalesce(m.is_name_match, false) desc,
				array_position($2, m.type),
				case when m.is_name_match then m.name_score end desc,
				m.valid_time desc nulls last,
				m.name collate "unicode" nulls last,
				m.id
			limit $6`,
		[
			typed,
			types,
			min_similarity,
			similar_names !== undefined,
			customer_id,
			max_suggestions,
		],
	);

	const workloads = new Map(
		(
			await get_workload_summaries(
				client,
				rows.filter(({ type }) => type === 'workload').map(({ id }) => id),
			)
		).map((workload) => [workload.id, workload]),
	);
	return rows.map(({ type, id, customer, matched_comment }) =>
		type === 'customer'
			? { type, customer, matched_comment }
			: { type, workload: workloads.get(id)!, matched_comment },
	);
}
