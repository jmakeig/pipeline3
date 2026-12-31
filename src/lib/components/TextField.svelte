<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import type { FormFields } from './form_fields.ts';

	interface Props extends Omit<HTMLInputAttributes, 'value'> {
		fields: FormFields;
		name: string;
		label: string;
		hint?: string;
		/** The value to start with. For something that exists, only a different value is a change. */
		current?: string;
		is_new?: boolean;
	}

	let {
		fields,
		name,
		label,
		hint,
		current = '',
		is_new = false,
		...attributes
	}: Props = $props();

	const issue = $derived(fields.get_issue(name));
</script>

<div class="field">
	<label for={name}>{label}</label>
	{#if hint}<small id="{name}_hint">{hint}</small>{/if}
	{#if !is_new}
		<input
			type="hidden"
			name="original:{name}"
			value={fields.get(`original:${name}`, current)}
		/>
	{/if}
	<input
		id={name}
		{name}
		value={fields.get(name, current)}
		autocomplete="off"
		aria-invalid={issue ? true : undefined}
		aria-describedby="{hint ? `${name}_hint` : ''} {issue
			? `${name}_issue`
			: ''}"
		{...attributes}
	/>
	{#if issue}<span class="issue" id="{name}_issue">{issue}</span>{/if}
</div>
