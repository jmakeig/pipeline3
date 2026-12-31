import type { Suggestion } from '#lib/server/api/pipeline_api.ts';

interface SuggestionRequest {
	text: string;
	/** Which to include. The first one ranks higher. */
	types: Suggestion['type'][];
	/** Ranks the best match first, whatever its type */
	is_best_first?: boolean;
	/** Finds only names that could be mistaken for the text. For workloads, only of this customer. */
	similar_names?: { customer_id: string | null };
}

/** Existing customers or workloads with a name like this one */
export interface SimilarSuggestions {
	name: string;
	suggestions: Suggestion[];
}

/** Asks the server for suggestions, from the browser. There are none if that fails. */
export async function fetch_suggestions(
	{ text, types, is_best_first, similar_names }: SuggestionRequest,
	signal: AbortSignal,
): Promise<Suggestion[]> {
	const params = new URLSearchParams({ q: text, types: types.join() });
	if (is_best_first) params.set('best_first', 'yes');
	if (similar_names) params.set('similar_to', similar_names.customer_id ?? '');
	try {
		const response = await fetch(`/suggestions?${params}`, { signal });
		if (!response.ok) return [];
		const suggestions: Suggestion[] = await response.json();
		for (const suggestion of suggestions) {
			if (suggestion.type === 'workload') {
				const { workload } = suggestion;
				workload.started_at = new Date(workload.started_at);
			}
		}
		return suggestions;
	} catch {
		// Suggestions only help. Without them, the form can still be submitted.
		return [];
	}
}
