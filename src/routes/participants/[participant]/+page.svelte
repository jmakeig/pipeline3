<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import SuggestionText from '#lib/components/SuggestionText.svelte';
	import type { Role } from '#lib/server/api/pipeline_api.ts';
	import { get_customer_url, get_workload_url } from '#lib/urls.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const person = $derived(data.person);
	const role_names: Record<Role, string> = {
		owner: 'Owner',
		collaborator: 'Collaborator',
	};
	const get_stage_name = (stage: number | null) =>
		data.stages.find(({ id }) => id === stage)?.name ?? 'No stage yet';
</script>

<svelte:head>
	<title>{person.name} · Pipeline</title>
</svelte:head>

<small><Icon name="participant" /> Participant</small>
<h1>{person.name}</h1>
<p>{person.email}</p>

<section>
	<h2><Icon name="workload" /> Workloads</h2>
	<ul class="plain">
		{#each data.participation.workloads as { workload, role } (workload.id)}
			<li>
				<a class="choice" href={get_workload_url(workload.customer, workload)}>
					<SuggestionText
						suggestion={{
							type: 'workload',
							workload: { ...workload, owners: [] },
							matched_comment: null,
						}}
						details={[get_stage_name(workload.stage), role_names[role]]}
					/>
				</a>
			</li>
		{:else}
			<li>None</li>
		{/each}
	</ul>
</section>

<section>
	<h2><Icon name="customer" /> Customers</h2>
	<ul class="plain">
		{#each data.participation.customers as { customer, role } (customer.id)}
			<li>
				<a class="choice" href={get_customer_url(customer)}>
					<strong>{customer.name}</strong>
					<small>{role_names[role]}</small>
				</a>
			</li>
		{:else}
			<li>None</li>
		{/each}
	</ul>
</section>
