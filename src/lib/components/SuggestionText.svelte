<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { page } from '$app/state';
	import { format_date } from '#lib/format.ts';
	import type {
		Suggestion,
		WorkloadSummary,
	} from '#lib/server/api/pipeline_api.ts';

	interface Props {
		suggestion: Suggestion;
		/** Whether to leave out the customer, because it's already clear */
		hide_customer?: boolean;
		/** Anything else worth knowing, e.g. the stage */
		details?: string[];
	}

	let { suggestion, hide_customer = false, details = [] }: Props = $props();

	/** Everything that helps to recognize a workload, above all one without a name */
	function describe(workload: WorkloadSummary): string {
		return [
			hide_customer ? '' : workload.customer.name,
			workload.name
				? ''
				: `started ${format_date(workload.started_at, page.data.locale, page.data.time_zone)}`,
			workload.owners.join(', '),
			...details,
		]
			.filter(Boolean)
			.join(' · ');
	}

	const comment = $derived(
		suggestion.matched_comment ??
			(suggestion.type === 'workload' && !suggestion.workload.name
				? suggestion.workload.latest_comment
				: null),
	);
</script>

{#if suggestion.type === 'workload'}
	<strong>
		<Icon name="workload" label="Workload" />
		{suggestion.workload.name ?? 'Unnamed workload'}
	</strong>
	<small>{describe(suggestion.workload)}</small>
{:else}
	<strong><Icon name="customer" /> {suggestion.customer.name}</strong>
	<small>Customer</small>
{/if}
{#if comment}<small class="comment">“{comment}”</small>{/if}

<style>
	strong,
	small {
		display: block;
	}

	.comment {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
