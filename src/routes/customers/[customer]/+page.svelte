<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import Attributes from '#lib/components/Attributes.svelte';
	import SuggestionText from '#lib/components/SuggestionText.svelte';
	import Timeline from '#lib/components/Timeline.svelte';
	import {
		get_new_event_url,
		get_url_name,
		get_workload_url,
	} from '#lib/urls.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const customer = $derived(data.customer);
	const get_stage_name = (stage: number | null) =>
		data.choices.stages.find(({ id }) => id === stage)?.name ?? 'No stage yet';
</script>

<svelte:head>
	<title>{customer.name} · Pipeline</title>
</svelte:head>

{#if data.added}<p role="status">Event added.</p>{/if}

<small><Icon name="customer" /> Customer</small>
<h1>{customer.name}</h1>
<p>
	<a class="button" href={data.add_event_url}>
		<Icon name="add_event" /> Add event
	</a>
</p>

<Attributes entity={customer} context={data} time_zone={data.time_zone} />

<section>
	<h2><Icon name="workload" /> Workloads</h2>
	<ul class="plain">
		{#each data.workloads as workload (workload.id)}
			<li>
				<a class="choice" href={get_workload_url(customer, workload)}>
					<SuggestionText
						suggestion={{ type: 'workload', workload, matched_comment: null }}
						hide_customer
						details={[get_stage_name(workload.stage)]}
					/>
				</a>
			</li>
		{/each}
	</ul>
</section>

<section>
	<h2><Icon name="event" /> History</h2>
	<p>
		<small>
			About {customer.name} as a whole. Each workload has its own history.
		</small>
	</p>
	<Timeline
		events={data.events}
		context={data}
		added={data.added}
		get_add_url={(place) =>
			get_new_event_url({
				customer: get_url_name(customer),
				about: 'customer',
				...place,
			})}
	/>
</section>
