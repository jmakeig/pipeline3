<script lang="ts">
	import type { Snippet } from 'svelte';
	import { format_number } from '#lib/format.ts';

	interface Props {
		/** What's listed, e.g. ['customer', 'customers'] */
		names: [one: string, several: string];
		/** The number on this page */
		count: number;
		/** The number on all pages */
		total: number;
		/** The position of the first one on this page, starting with 1 */
		first: number;
		previous_url: string | null;
		next_url: string | null;
		locale: string;
		children: Snippet;
	}
	let {
		names,
		count,
		total,
		first,
		previous_url,
		next_url,
		locale,
		children,
	}: Props = $props();
</script>

<div class="results">
	<p role="status">
		{#if count > 0}
			{format_number(total, locale)}
			{total === 1 ? names[0] : names[1]}{previous_url || next_url
				? `, showing ${format_number(first, locale)} to ${format_number(
						first + count - 1,
						locale,
					)}`
				: ''}
		{:else}
			Nothing found.
		{/if}
	</p>
	{#if count > 0}{@render children()}{/if}
	{#if previous_url || next_url}
		<nav aria-label="Pages of {names[1]}">
			{#if previous_url}<a href={previous_url} rel="prev">Previous</a>{/if}
			{#if next_url}<a href={next_url} rel="next">Next</a>{/if}
		</nav>
	{/if}
</div>

<style>
	.results {
		min-width: 0;
	}

	/* For a name so long that a table doesn't fit, so that the page itself never scrolls sideways */
	.results:has(:global(table)) {
		overflow-x: auto;
	}

	nav {
		display: flex;
		gap: var(--space_m);
		margin-block: var(--space_m);
	}

	nav a {
		padding-block: var(--space_s);
	}
</style>
