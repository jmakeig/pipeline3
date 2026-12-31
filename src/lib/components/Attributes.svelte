<script lang="ts">
	import {
		attribute_keys,
		attribute_names,
		describe_value,
		type AttributeContext,
	} from '#lib/attributes.ts';
	import { format_date } from '#lib/format.ts';
	import { require_value } from '#lib/require_value.ts';
	import type { AttributeValues } from '#lib/server/api/accumulate.ts';
	import type {
		Customer,
		EventChanges,
		Workload,
	} from '#lib/server/api/pipeline_api.ts';
	import { get_participant_url } from '#lib/urls.ts';

	interface Props {
		entity: Customer | Workload;
		context: AttributeContext;
		time_zone: string;
		stage_since?: Date | null;
	}

	let { entity, context, time_zone, stage_since = null }: Props = $props();

	// The name is the title of the page, and the label is in its address.
	const attributes = $derived.by(() => {
		// Those that don't apply are undefined, e.g. the stage of a customer.
		const all: Partial<AttributeValues> = entity;
		return attribute_keys.flatMap((key) => {
			const value = all[key];
			if (value === undefined || key === 'name' || key === 'label') return [];
			return {
				key,
				values: Array.isArray(value) ? value : [value ?? []].flat(),
			};
		});
	});

	/** The address of a participant */
	const get_url = (id: string | number) =>
		get_participant_url(
			require_value(
				context.participants.find((each) => each.id === id),
				`participant ${id}`,
			),
		);
</script>

{#snippet item(key: keyof EventChanges, value: string | number)}
	{#if key === 'owners' || key === 'collaborators'}
		<a href={get_url(value)}>{describe_value(key, value, context)}</a>
	{:else}
		{describe_value(key, value, context)}
	{/if}
{/snippet}

<dl>
	{#each attributes as { key, values } (key)}
		<dt>{attribute_names[key]}</dt>
		<dd>
			{#each values as value, index (value)}
				{index > 0 ? ', ' : ''}{@render item(key, value)}
			{:else}
				<span class="empty">Not set</span>
			{/each}
			{#if key === 'stage' && stage_since}
				<small>
					since {format_date(stage_since, context.locale, time_zone)}
				</small>
			{/if}
		</dd>
	{/each}
</dl>

<style>
	.empty {
		color: var(--text_muted);
	}
</style>
