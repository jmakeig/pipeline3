<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import Attributes from '#lib/components/Attributes.svelte';
	import Timeline from '#lib/components/Timeline.svelte';
	import {
		get_customer_url,
		get_new_event_url,
		get_url_name,
	} from '#lib/urls.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const customer = $derived(data.customer);
	const workload = $derived(data.workload);
	const name = $derived(workload.name ?? 'Unnamed workload');
</script>

<svelte:head>
	<title>{name}, {customer.name} · Pipeline</title>
</svelte:head>

{#if data.added}<p role="status">Event added.</p>{/if}

<small>
	<Icon name="workload" /> Workload of
	<a href={get_customer_url(customer)}>{customer.name}</a>
</small>
<h1>{name}</h1>
<p>
	<a class="button" href={data.add_event_url}>
		<Icon name="add_event" /> Add event
	</a>
</p>

<Attributes
	entity={workload}
	context={data}
	time_zone={data.time_zone}
	stage_since={data.stage_since}
/>

<section>
	<h2><Icon name="event" /> History</h2>
	<Timeline
		events={data.events}
		context={data}
		added={data.added}
		get_add_url={(place) =>
			get_new_event_url({
				customer: get_url_name(customer),
				workload: get_url_name(workload),
				...place,
			})}
	/>
</section>
