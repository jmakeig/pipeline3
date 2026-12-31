import type { PoolClient } from 'pg';
import { clean_text } from '../api/text.ts';
import type { CustomerSummary, Suggestion } from '../api/pipeline_api.ts';

const max_text_length = 200;

/**
 * How much of what was typed has to be found, from 0 to 1. This is low enough for a typo or two, such
 * as "wharehouse", and high enough to leave out unrelated names.
 */
const min_similarity = 0.5;

export interface Match {
	type: Suggestion['type'];
	id: string;
	customer: CustomerSummary;
	is_name_match: boolean;
	comment: string | null;
}

export interface MatchOptions {
	text: string;
	/** The first one ranks higher, or only settles ties if the best match goes first. */
	types: Suggestion['type'][];
	is_best_first?: boolean;
	/** Finds only names that could be mistaken for the text, optionally only of one customer. */
	similar_names?: { customer_id: string | null };
	/** Which of the matching comments to return for each customer or workload */
	comment: 'latest' | 'best';
	/** Null for all of them */
	limit: number | null;
}

/** Customers and workloads whose name, label, or a comment is like the text */
export async function find_matches(
	client: PoolClient,
	{
		text,
		types,
		is_best_first = false,
		similar_names,
		comment,
		limit,
	}: MatchOptions,
): Promise<Match[]> {
	const typed = clean_text(text).slice(0, max_text_length);
	if (!typed) return [];

	// word_similarity finds the words of the first argument in the second. Looking for a duplicate
	// goes both ways, so that "Acme Corporation" finds "Acme".
	const { rows } = await client.query<Match>(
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
					order by
						case when $8 = 'best' then word_similarity($1, e.comment) end desc,
						e.valid_time desc
					limit 1
				) m on true
			)
			select m.type, m.id,
				json_build_object('id', c.customer, 'name', c.name, 'label', c.label) as customer,
				coalesce(m.is_name_match, false) as is_name_match,
				m.comment
			from matched m
			join pipeline.customer c using (customer)
			where m.is_name_match or m.comment is not null
			order by
				coalesce(m.is_name_match, false) desc,
				case when not $7 then array_position($2, m.type) end,
				case when m.is_name_match then m.name_score end desc,
				array_position($2, m.type),
				m.valid_time desc nulls last,
				m.name collate "unicode" nulls last,
				m.id
			limit $6`,
		[
			typed,
			types,
			min_similarity,
			similar_names !== undefined,
			similar_names?.customer_id ?? null,
			limit,
			is_best_first,
			comment,
		],
	);

	return rows;
}
