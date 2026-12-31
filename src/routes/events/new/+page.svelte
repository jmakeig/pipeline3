<script lang="ts">
	import { page } from '$app/state';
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
	<FindEntity {...data} />
{:else if data.step === 'choose_workload'}
	<ChooseWorkload {...data} />
{:else}
	<!-- The address says what the event is about. For anything else, start over with an empty form. -->
	{#key page.url.search}
		<EventForm {data} {form} author={data.participant!.id} />
	{/key}
{/if}
