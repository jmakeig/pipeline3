<script lang="ts">
	import type { PageProps } from './$types';
	import ChooseWorkload from './ChooseWorkload.svelte';
	import EventForm from './EventForm.svelte';
	import FindEntity from './FindEntity.svelte';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Add event · Pipeline</title>
</svelte:head>

{#if data.step === 'find'}
	<!-- Start over when the search changes, e.g. after going back -->
	{#key data.text}<FindEntity {...data} />{/key}
{:else if data.step === 'choose_workload'}
	<ChooseWorkload {...data} />
{:else}
	{#key `${data.customer?.id} ${data.workload?.id} ${data.is_about_workload} ${data.new_name} ${data.before?.id} ${data.same_as?.id}`}
		<EventForm {data} {form} author={data.participant!.id} />
	{/key}
{/if}
