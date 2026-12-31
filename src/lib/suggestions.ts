import type {
	Customer,
	CustomerSummary,
	Suggestion,
	Workload,
	WorkloadSummary,
} from '#lib/server/api/pipeline_api.ts';

/** What identifies a customer or workload in a URL */
export function get_url_name(
	entity: CustomerSummary | WorkloadSummary | Customer | Workload,
): string {
	return entity.label ?? entity.id;
}

export function get_new_event_url(params: {
	customer?: string;
	workload?: string;
	new_customer?: string;
	new_workload?: string;
	about?: 'customer';
}): string {
	return `/events/new?${new URLSearchParams(params)}`;
}

interface SuggestionRequest {
	text: string;
	/** Which to include. The first one ranks higher. */
	types: Suggestion['type'][];
	/** Finds only names that could be mistaken for the text. For workloads, only of this customer. */
	similar_names?: { customer_id: string | null };
}

/** Asks the server for suggestions, from the browser. There are none if that fails. */
export async function fetch_suggestions(
	{ text, types, similar_names }: SuggestionRequest,
	signal: AbortSignal,
): Promise<Suggestion[]> {
	const params = new URLSearchParams({ q: text, types: types.join() });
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
