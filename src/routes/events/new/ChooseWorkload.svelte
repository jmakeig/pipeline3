<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import SuggestionText from '#lib/components/SuggestionText.svelte';
	import type {
		Customer,
		WorkloadSummary,
	} from '#lib/server/api/pipeline_api.ts';
	import { get_new_event_url, get_url_name } from '#lib/urls.ts';

	interface Props {
		customer: Customer;
		workloads: WorkloadSummary[];
	}

	let { customer, workloads }: Props = $props();

	const customer_name = $derived(get_url_name(customer));
</script>

<h1><Icon name="add_event" /> Add event for {customer.name}</h1>

<h2>Which workload is it about?</h2>
<ul class="plain">
	{#each workloads as workload (workload.id)}
		<li>
			<a
				class="choice"
				href={get_new_event_url({
					customer: customer_name,
					workload: get_url_name(workload),
				})}
			>
				<SuggestionText
					suggestion={{ type: 'workload', workload, matched_comment: null }}
					hide_customer
				/>
			</a>
		</li>
	{/each}
	<li>
		<a
			class="choice"
			href={get_new_event_url({ customer: customer_name, about: 'customer' })}
		>
			<strong>No specific workload</strong>
			<small>It’s about {customer.name} as a whole</small>
		</a>
	</li>
</ul>

<form action="/events/new">
	<h2>Or start a new workload</h2>
	<input type="hidden" name="customer" value={customer_name} />
	<label for="new_workload">Name</label>
	<small>Leave this empty if you don’t know it yet.</small>
	<input id="new_workload" name="new_workload" autocomplete="off" />
	<button class="quiet">Continue</button>
</form>

<p class="other"><a href="/events/new">Choose another customer</a></p>

<style>
	form {
		margin-block: var(--space_l);
	}

	form button {
		margin-top: var(--space_s);
	}
</style>
