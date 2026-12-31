import { json } from '@sveltejs/kit';
import type { Suggestion } from '#lib/server/api/pipeline_api.ts';
import { api } from '#lib/server/index.ts';
import type { RequestHandler } from './$types';

const all_types: Suggestion['type'][] = ['workload', 'customer'];
const is_type = (type: string): type is Suggestion['type'] =>
	all_types.some((each) => each === type);

/** Suggestions for the browser to show while someone is typing */
export const GET: RequestHandler = async ({ url }) => {
	const requested = url.searchParams.get('types')?.split(',') ?? all_types;
	const similar_to = url.searchParams.get('similar_to');
	return json(
		await api.suggest({
			text: url.searchParams.get('q') ?? '',
			types: requested.filter(is_type),
			is_best_first: url.searchParams.has('best_first'),
			similar_names:
				similar_to === null ? undefined : { customer_id: similar_to || null },
		}),
	);
};
