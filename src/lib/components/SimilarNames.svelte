<script lang="ts">
	import type { Suggestion } from '#lib/server/api/pipeline_api.ts';
	import {
		fetch_suggestions,
		type SimilarSuggestions,
	} from '#lib/suggestions.ts';
	import { get_new_event_url, get_url_name } from '#lib/urls.ts';
	import SuggestionText from './SuggestionText.svelte';

	interface Props {
		type: Suggestion['type'];
		/** The name of something new */
		name: string;
		/** Whose workloads to look at */
		customer_id?: string | null;
		/** What the server already found, which can be for an earlier name */
		initial: SimilarSuggestions;
	}

	let { type, name, customer_id = null, initial }: Props = $props();

	const delay = 300;

	/** What's shown, until the server or a later request finds something else */
	let latest = $derived(initial);

	$effect(() => {
		const next_name = name.trim();
		if (next_name === latest.name.trim()) return;
		const request = new AbortController();
		const timer = setTimeout(async () => {
			const found = await fetch_suggestions(
				{ text: next_name, types: [type], similar_names: { customer_id } },
				request.signal,
			);
			if (request.signal.aborted) return;
			latest = { name: next_name, suggestions: found };
		}, delay);
		return () => {
			clearTimeout(timer);
			request.abort();
		};
	});

	function get_url(suggestion: Suggestion): string {
		return suggestion.type === 'customer'
			? get_new_event_url({ customer: get_url_name(suggestion.customer) })
			: get_new_event_url({
					customer: get_url_name(suggestion.workload.customer),
					workload: get_url_name(suggestion.workload),
				});
	}
</script>

<div role="status">
	{#if latest.suggestions.length > 0}
		<div class="notice">
			<p>
				{type === 'customer'
					? 'Is it one of these existing customers?'
					: 'Is it one of these existing workloads?'}
			</p>
			<ul class="plain">
				{#each latest.suggestions as suggestion (get_url(suggestion))}
					<li>
						<a class="choice" href={get_url(suggestion)}>
							<SuggestionText {suggestion} hide_customer />
						</a>
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</div>

<style>
	.notice {
		margin-bottom: var(--space_m);
		padding: var(--space_m);
		border: 1px solid var(--border);
		border-inline-start: 4px solid var(--accent);
		border-radius: var(--radius);
	}

	p {
		margin-bottom: var(--space_s);
	}
</style>
