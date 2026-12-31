import type { PoolClient } from 'pg';
import { require_value } from '../../require_value.ts';
import { is_id } from '../api/labels.ts';
import type { Suggestion, SuggestionQuery } from '../api/pipeline_api.ts';
import { find_matches } from './matches.ts';
import { get_workload_summaries } from './summaries.ts';

const max_suggestions = 8;

export async function suggest(
	client: PoolClient,
	query: SuggestionQuery,
): Promise<Suggestion[]> {
	const customer_id = query.similar_names?.customer_id;
	if (customer_id && !is_id(customer_id)) return [];
	const matches = await find_matches(client, {
		...query,
		comment: 'latest',
		limit: max_suggestions,
	});
	const workloads = new Map(
		(
			await get_workload_summaries(
				client,
				matches.filter(({ type }) => type === 'workload').map(({ id }) => id),
			)
		).map((workload) => [workload.id, workload]),
	);
	return matches.map(({ type, id, customer, is_name_match, comment }) => {
		const matched_comment = is_name_match ? null : comment;
		return type === 'customer'
			? { type, customer, matched_comment }
			: {
					type,
					workload: require_value(workloads.get(id), `workload ${id}`),
					matched_comment,
				};
	});
}
