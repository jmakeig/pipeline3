<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import SuggestionText from '#lib/components/SuggestionText.svelte';
	import TypeAhead from '#lib/components/TypeAhead.svelte';
	import type { Suggestion } from '#lib/server/api/pipeline_api.ts';
	import { get_new_event_url, get_url_name } from '#lib/urls.ts';

	interface Props {
		text: string;
		suggestions: Suggestion[];
	}

	let { text, suggestions }: Props = $props();

	function get_url(suggestion: Suggestion): string {
		return suggestion.type === 'customer'
			? get_new_event_url({ customer: get_url_name(suggestion.customer) })
			: get_new_event_url({
					customer: get_url_name(suggestion.workload.customer),
					workload: get_url_name(suggestion.workload),
				});
	}

	function get_new_customer_option(name: string) {
		return {
			text: `New customer “${name}”`,
			url: get_new_event_url({ new_customer: name }),
		};
	}
</script>

<h1><Icon name="add_event" /> Add event</h1>

<form action="/events/new">
	<TypeAhead
		name="q"
		label="Which workload or customer is it about?"
		{text}
		autofocus
		types={['workload', 'customer']}
		{get_url}
		get_last_option={get_new_customer_option}
	/>
	<p class="hint">
		<small>
			Search by name, or by something from a recent comment. For a new workload,
			choose its customer. For a new customer, enter its name.
		</small>
	</p>
	<button class="quiet">Search</button>
</form>

{#if text}
	<section>
		<h2>
			{suggestions.length > 0
				? `Matches for “${text}”`
				: `Nothing matches “${text}”`}
		</h2>
		<ul class="plain">
			{#each suggestions as suggestion (get_url(suggestion))}
				<li>
					<a class="choice" href={get_url(suggestion)}>
						<SuggestionText {suggestion} />
					</a>
				</li>
			{/each}
			<li>
				<a class="choice" href={get_new_customer_option(text).url}>
					{get_new_customer_option(text).text}
				</a>
			</li>
		</ul>
	</section>
{/if}

<style>
	.hint {
		margin-block: var(--space_s) var(--space_m);
	}

	section {
		margin-top: var(--space_l);
	}
</style>
