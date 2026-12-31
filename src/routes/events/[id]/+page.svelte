<script lang="ts">
	import { format_date } from '#lib/format.ts';
	import { get_new_event_url, get_url_name } from '#lib/suggestions.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const event = $derived(data.event);
	const about = $derived(
		event.workload
			? (event.workload.name ?? 'Unnamed workload')
			: event.customer.name,
	);
	const another_url = $derived(
		get_new_event_url({
			customer: get_url_name(event.customer),
			...(event.workload
				? { workload: get_url_name(event.workload) }
				: { about: 'customer' }),
		}),
	);
</script>

<svelte:head>
	<title>{about} · Pipeline</title>
</svelte:head>

{#if data.was_added}<p role="status">Event added.</p>{/if}

<h1>{about}</h1>
{#if event.workload}<p>{event.customer.name}</p>{/if}

<blockquote>{event.comment ?? `Created ${about}`}</blockquote>
<p>
	<small>
		{event.author.name} · {format_date(
			event.valid_time,
			data.locale,
			event.time_zone,
		)}
	</small>
</p>

<ul class="plain">
	<li>
		<a href={another_url}>
			Add another event for this {event.workload ? 'workload' : 'customer'}
		</a>
	</li>
	<li><a href="/events/new">Add an event for something else</a></li>
</ul>

<style>
	blockquote {
		margin: 0 0 var(--space_s);
		padding-inline-start: var(--space_m);
		border-inline-start: 4px solid var(--border);
		white-space: pre-line;
	}
</style>
