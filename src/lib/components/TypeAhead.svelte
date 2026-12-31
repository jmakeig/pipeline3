<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import type { Suggestion } from '#lib/server/api/pipeline_api.ts';
	import { fetch_suggestions } from '#lib/suggestions.ts';
	import SuggestionText from './SuggestionText.svelte';

	// Without JavaScript, this is an ordinary search field: put it in a form that loads a page of
	// results. With JavaScript, pressing Enter without choosing a suggestion does the same.

	interface Props {
		name: string;
		label: string;
		text?: string;
		/** Which to suggest. The first one ranks higher. */
		types: Suggestion['type'][];
		is_best_first?: boolean;
		get_url: (suggestion: Suggestion) => string;
		/** Another option to show below the suggestions, e.g. to create something with this name */
		get_last_option?: (text: string) => { text: string; url: string };
		/** Whether to start typing here right away */
		autofocus?: boolean;
		/** Shows the label inside the field instead of above it */
		is_compact?: boolean;
	}

	let {
		name,
		label,
		text = '',
		types,
		get_url,
		get_last_option,
		is_best_first = false,
		autofocus = false,
		is_compact = false,
	}: Props = $props();

	const id = $props.id();
	const delay = 120;

	let typed = $derived(text);
	let suggestions: Suggestion[] = $state.raw([]);
	/** What the suggestions are for, which is behind what's typed until the server responds */
	let suggested_text = $state('');
	let is_open = $state(false);
	/** The option chosen with the arrow keys, or -1 */
	let active = $state(-1);

	let request = new AbortController();
	let timer: ReturnType<typeof setTimeout> | undefined;

	const last_option = $derived(
		suggested_text ? get_last_option?.(suggested_text) : undefined,
	);
	const urls = $derived([
		...suggestions.map(get_url),
		...(last_option ? [last_option.url] : []),
	]);
	const is_expanded = $derived(is_open && urls.length > 0);

	function stop(): void {
		clearTimeout(timer);
		request.abort();
	}

	function clear(): void {
		stop();
		is_open = false;
		active = -1;
		suggestions = [];
		suggested_text = '';
	}

	function update(): void {
		stop();
		active = -1;
		const next_text = typed.trim();
		if (!next_text) return clear();
		timer = setTimeout(async () => {
			request = new AbortController();
			const { signal } = request;
			const found = await fetch_suggestions(
				{ text: next_text, types, is_best_first },
				signal,
			);
			// Something else was typed in the meantime.
			if (signal.aborted) return;
			suggestions = found;
			suggested_text = next_text;
			active = -1;
			is_open = true;
		}, delay);
	}

	function press_key(event: KeyboardEvent): void {
		// Enter and the arrow keys also choose characters, e.g. in Japanese.
		if (event.isComposing) return;
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			if (urls.length === 0) return;
			event.preventDefault();
			const step = event.key === 'ArrowDown' ? 1 : -1;
			// Goes through the options and back to the field itself, which is -1.
			const count = urls.length + 1;
			active = is_expanded
				? ((active + 1 + step + count) % count) - 1
				: step === 1
					? 0
					: urls.length - 1;
			is_open = true;
		} else if (event.key === 'Escape' && is_expanded) {
			event.preventDefault();
			is_open = false;
			active = -1;
		} else if (event.key === 'Enter' && is_expanded && active >= 0) {
			event.preventDefault();
			goto(urls[active]!);
		}
	}

	$effect(() => stop);

	// This can stay on the screen while the page around it changes, so it has to start over.
	afterNavigate(({ type }) => {
		if (type === 'enter') return;
		typed = text;
		clear();
	});

	$effect(() => {
		if (is_expanded && active >= 0) {
			document
				.getElementById(`${id}_${active}`)
				?.scrollIntoView({ block: 'nearest' });
		}
	});
</script>

{#snippet option(index: number, url: string, content: import('svelte').Snippet)}
	<!-- Keys are handled by the field, which keeps the focus. -->
	<a
		id="{id}_{index}"
		href={url}
		role="option"
		aria-selected={index === active}
		tabindex="-1"
		onmousedown={(event) => event.preventDefault()}
	>
		{@render content()}
	</a>
{/snippet}

<label for={id} class={{ visually_hidden: is_compact }}>{label}</label>
<div class="type_ahead">
	<!-- Only for a page where searching is the first and only thing to do -->
	<!-- svelte-ignore a11y_autofocus -->
	<input
		{id}
		type="search"
		{name}
		bind:value={typed}
		oninput={update}
		onkeydown={press_key}
		onfocus={() => (is_open = true)}
		onblur={() => (is_open = false)}
		role="combobox"
		aria-expanded={is_expanded}
		aria-controls={is_expanded ? `${id}_options` : undefined}
		aria-autocomplete="list"
		aria-activedescendant={is_expanded && active >= 0
			? `${id}_${active}`
			: undefined}
		autocomplete="off"
		autocapitalize="off"
		spellcheck="false"
		enterkeyhint="search"
		placeholder={is_compact ? label : undefined}
		{autofocus}
	/>
	{#if is_expanded}
		<div class="options" id="{id}_options" role="listbox" aria-label={label}>
			{#each suggestions as suggestion, index (get_url(suggestion))}
				{#snippet content()}<SuggestionText {suggestion} />{/snippet}
				{@render option(index, urls[index]!, content)}
			{/each}
			{#if last_option}
				{#snippet content()}{last_option.text}{/snippet}
				{@render option(suggestions.length, last_option.url, content)}
			{/if}
		</div>
	{/if}
	<div class="visually_hidden" role="status">
		{#if is_expanded}
			{suggestions.length === 1
				? '1 suggestion'
				: `${suggestions.length} suggestions`}
		{/if}
	</div>
</div>

<style>
	.type_ahead {
		position: relative;
	}

	.options {
		position: absolute;
		inset: calc(100% + var(--space_xs)) 0 auto;
		z-index: 1;
		max-height: 60dvh;
		margin: 0;
		padding: var(--space_xs);
		overflow-y: auto;
		border: 1px solid var(--border_control);
		border-radius: var(--radius);
		background: var(--surface);
		box-shadow: 0 0.5rem 1.5rem rgb(0 0 0 / 0.2);
	}

	a {
		display: block;
		min-height: var(--control_height);
		padding: var(--space_s);
		border-radius: calc(var(--radius) - var(--space_xs));
		color: inherit;
		text-decoration: none;
	}

	[aria-selected='true'] {
		outline: 2px solid var(--accent);
		background: var(--background);
	}

	@media (hover: hover) {
		a:hover {
			background: var(--background);
		}
	}
</style>
