<script lang="ts">
	import type { Choice, StageChoice } from '#lib/server/api/pipeline_api.ts';
	import type { FormFields } from './form_fields.ts';

	interface Props {
		fields: FormFields;
		name: string;
		label: string;
		choices: (Choice | StageChoice)[];
		current: string | number | null;
	}

	let { fields, name, label, choices, current }: Props = $props();

	const issue = $derived(fields.get_issue(name));
	const selected = $derived(fields.get(name, ''));
	const current_name = $derived(choices.find(({ id }) => id === current)?.name);
</script>

<div class="field">
	<label for={name}>{label}</label>
	<select
		id={name}
		{name}
		value={selected}
		aria-invalid={issue ? true : undefined}
		aria-describedby={issue ? `${name}_issue` : undefined}
	>
		<!-- The current value can also be chosen again, to log that it already applied earlier. -->
		<option value="" selected={selected === ''}>
			{current_name ? `${current_name} (no change)` : 'Not set'}
		</option>
		{#each choices.filter(({ is_retired }) => !is_retired) as { id, name: text } (id)}
			<option value={String(id)} selected={selected === String(id)}>
				{text}
			</option>
		{/each}
		{#if current_name}
			<option value="-" selected={selected === '-'}>Clear</option>
		{/if}
	</select>
	{#if issue}<span class="issue" id="{name}_issue">{issue}</span>{/if}
</div>
