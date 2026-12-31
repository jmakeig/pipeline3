<script lang="ts">
	import type { FormFields } from './form_fields.ts';

	interface Props {
		fields: FormFields;
		name: string;
		label: string;
		choices: { id: string; name: string; is_retired?: boolean }[];
		/** IDs */
		current: string[];
	}

	let { fields, name, label, choices, current }: Props = $props();

	const issue = $derived(fields.get_issue(name));
	const selected = $derived(fields.get_all(name, current));
	const current_names = $derived(
		choices.filter(({ id }) => current.includes(id)).map(({ name }) => name),
	);
</script>

<details class="set" id={name} open={issue !== undefined}>
	<summary>
		{label}: <span class="names">{current_names.join(', ') || 'None'}</span>
	</summary>
	{#each fields.get_all(`original:${name}`, current) as id (id)}
		<input type="hidden" name="original:{name}" value={id} />
	{/each}
	<fieldset>
		<legend class="visually_hidden">{label}</legend>
		{#each choices.filter(({ id, is_retired }) => !is_retired || current.includes(id)) as choice (choice.id)}
			<label class="check">
				<input
					type="checkbox"
					{name}
					value={choice.id}
					checked={selected.includes(choice.id)}
				/>
				{choice.name}
			</label>
		{:else}
			<p>There’s nothing to choose from yet.</p>
		{/each}
	</fieldset>
	{#if issue}<span class="issue">{issue}</span>{/if}
</details>

<style>
	.names {
		font-weight: 400;
	}
</style>
