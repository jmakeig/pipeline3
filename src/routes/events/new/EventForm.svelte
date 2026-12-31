<script lang="ts">
	import { enhance } from '$app/forms';
	import { FormFields } from '#lib/components/form_fields.ts';
	import ChoiceField from '#lib/components/ChoiceField.svelte';
	import SetField from '#lib/components/SetField.svelte';
	import SimilarNames from '#lib/components/SimilarNames.svelte';
	import SuggestionText from '#lib/components/SuggestionText.svelte';
	import TextField from '#lib/components/TextField.svelte';
	import { format_number, get_currency_symbol } from '#lib/format.ts';
	import { get_new_event_url, get_url_name } from '#lib/suggestions.ts';
	import type { PageData, PageProps } from './$types';

	interface Props {
		data: Extract<PageData, { step: 'form' }>;
		form: PageProps['form'];
		/** The ID of the signed-in participant */
		author: string;
	}

	let { data, form, author }: Props = $props();

	const customer = $derived(data.customer);
	const workload = $derived(data.workload);
	const choices = $derived(data.choices);

	const fields = new FormFields(() => form);
	let is_saving = $state(false);
	/** A problem that isn't about what was entered, such as a lost connection */
	let failure = $state('');
	let is_signed_out = $state(false);
	let problems: HTMLElement | undefined = $state();

	// svelte-ignore state_referenced_locally
	let customer_name = $state(fields.get('customer.name', data.new_name));
	// svelte-ignore state_referenced_locally
	let workload_name = $state(
		fields.get('workload.name', data.customer ? data.new_name : ''),
	);
	// svelte-ignore state_referenced_locally
	let time_zone = $state(fields.get('time_zone', data.form_time_zone ?? ''));

	// Whoever creates a customer or workload is its owner, unless they choose someone else.
	const workload_owners = $derived(workload?.owners ?? [author]);
	const customer_owners = $derived(customer?.owners ?? [author]);
	const is_participating = $derived.by(() => {
		const entity = data.is_about_workload ? workload : customer;
		return (
			!entity || [...entity.owners, ...entity.collaborators].includes(author)
		);
	});

	$effect(() => {
		// The browser knows best, for example while traveling.
		if (!form) time_zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
	});

	$effect(() => {
		if (form?.issues.length || failure) problems?.focus();
	});

	const currency = $derived(get_currency_symbol(data.locale));

	const get_amount = (amount: number | null | undefined) =>
		typeof amount === 'number' ? format_number(amount, data.locale) : '';

	const has_field = (name: string) =>
		/^(comment|customer|workload|customer_changes|workload_changes|valid_time|time_zone)(\.|$)/.test(
			name,
		) &&
		!['customer', 'workload', 'customer_changes', 'workload_changes'].includes(
			name,
		);
</script>

<h1>Add event</h1>

<div class="about">
	{#if workload && data.workload_summary}
		<p>
			<SuggestionText
				suggestion={{
					type: 'workload',
					workload: data.workload_summary,
					matched_comment: null,
				}}
			/>
		</p>
	{:else if customer}
		<p>
			<strong>{customer.name}</strong>
			<small>{data.is_about_workload ? 'New workload' : 'Customer'}</small>
		</p>
	{:else}
		<p><strong>New customer</strong></p>
	{/if}
	<a
		href={customer
			? get_new_event_url({ customer: get_url_name(customer) })
			: '/events/new'}
	>
		Change
	</a>
</div>

{#if failure || form?.issues.length}
	<div class="problems" role="alert" tabindex="-1" bind:this={problems}>
		<p><strong>This wasn’t saved.</strong> {failure}</p>
		{#if is_signed_out}
			<p>
				<a href="/sign-in" target="_blank">Sign in in a new tab</a>, then come
				back and save again.
			</p>
		{/if}
		{#if !failure}
			<ul>
				{#each form?.issues ?? [] as { field, message } (`${field} ${message}`)}
					<li>
						{#if has_field(field)}
							<a href="#{field}">{message}</a>
						{:else}
							{message}
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</div>
{/if}

<form
	method="post"
	novalidate
	{@attach enhance(({ cancel }) => {
		if (is_saving) return cancel();
		is_saving = true;
		failure = '';
		is_signed_out = false;
		return async ({ result, update }) => {
			is_saving = false;
			if (result.type === 'error') {
				// The default would replace the form, along with everything entered, by an error page.
				failure = `${
					result.status
						? result.error.message
						: 'Pipeline can’t be reached. Check your connection and try again.'
				} What you entered is still here.`;
			} else if (
				result.type === 'redirect' &&
				result.location.startsWith('/sign-in')
			) {
				failure = 'You’ve been signed out. What you entered is still here.';
				is_signed_out = true;
			} else {
				await update({ reset: false, navigate: result.type === 'redirect' });
			}
		};
	})}
>
	{#if !customer}
		<TextField
			{fields}
			name="customer.name"
			label="Customer’s name"
			current={data.new_name}
			is_new
			required
			oninput={(event) => (customer_name = event.currentTarget.value)}
		/>
		<SimilarNames type="customer" name={customer_name} initial={data.similar} />
		<details class="label" open={fields.has_issue('customer.label')}>
			<summary>Label</summary>
			<TextField
				{fields}
				name="customer.label"
				label="Customer’s label"
				hint="Used in links, like “acme-corp”. Leave this empty to make it from the name."
				is_new
				autocapitalize="off"
			/>
		</details>

		<fieldset class="field">
			<legend>What is this event about?</legend>
			<label class="check">
				<input
					type="radio"
					name="about"
					value="workload"
					checked={fields.get('about', 'workload') !== 'customer'}
				/>
				A workload
			</label>
			<label class="check">
				<input
					type="radio"
					name="about"
					value="customer"
					checked={fields.get('about', 'workload') === 'customer'}
				/>
				The customer as a whole
			</label>
		</fieldset>
	{/if}

	{#if data.is_about_workload && !workload}
		<div class="workload_only">
			<TextField
				{fields}
				name="workload.name"
				label="Workload’s name"
				hint="Leave this empty if you don’t know it yet."
				current={customer ? data.new_name : ''}
				is_new
				oninput={(event) => (workload_name = event.currentTarget.value)}
			/>
			{#if customer}
				<SimilarNames
					type="workload"
					name={workload_name}
					customer_id={customer.id}
					initial={data.similar}
				/>
			{/if}
			<details class="label" open={fields.has_issue('workload.label')}>
				<summary>Label</summary>
				<TextField
					{fields}
					name="workload.label"
					label="Workload’s label"
					hint="Used in links, like “fraud-detection”. Leave this empty to make it from the name."
					is_new
					autocapitalize="off"
				/>
			</details>
		</div>
	{/if}

	<div class="field">
		<label for="comment">What happened?</label>
		<!-- svelte-ignore a11y_autofocus -->
		<textarea
			id="comment"
			name="comment"
			rows="4"
			required
			autofocus={!form && customer !== null}
			aria-invalid={fields.get_issue('comment') ? true : undefined}
			aria-describedby={fields.get_issue('comment')
				? 'comment_issue'
				: undefined}
			value={fields.get('comment', '')}></textarea>
		{#if fields.get_issue('comment')}
			<span class="issue" id="comment_issue">
				{fields.get_issue('comment')}
			</span>
		{/if}
	</div>

	{#if data.is_about_workload}
		<div class="workload_only">
			<ChoiceField
				{fields}
				name="workload_changes.stage"
				label="Stage"
				choices={choices.stages}
				current={workload?.stage ?? null}
			/>
			<details
				class="section"
				open={fields.has_issue('workload_changes.') &&
					!fields.get_issue('workload_changes.stage')}
			>
				<summary>More about the workload</summary>
				<div class="columns">
					<TextField
						{fields}
						name="workload_changes.size"
						label="Size ({currency})"
						current={get_amount(workload?.size)}
						inputmode="text"
					/>
					<TextField
						{fields}
						name="workload_changes.close_date"
						label="Close date"
						type="date"
						current={workload?.close_date ?? ''}
					/>
				</div>
				<SetField
					{fields}
					name="workload_changes.competitors"
					label="Competitors"
					choices={choices.competitors}
					current={workload?.competitors ?? []}
				/>
				<SetField
					{fields}
					name="workload_changes.source_environments"
					label="Source environments"
					choices={choices.source_environments}
					current={workload?.source_environments ?? []}
				/>
				<SetField
					{fields}
					name="workload_changes.owners"
					label="Owners"
					choices={data.participants}
					current={workload_owners}
				/>
				<SetField
					{fields}
					name="workload_changes.collaborators"
					label="Collaborators"
					choices={data.participants}
					current={workload?.collaborators ?? []}
				/>
				{#if workload}
					<div class="columns">
						<TextField
							{fields}
							name="workload_changes.name"
							label="Workload’s name"
							current={workload.name ?? ''}
						/>
						<TextField
							{fields}
							name="workload_changes.label"
							label="Workload’s label"
							current={workload.label ?? ''}
							autocapitalize="off"
						/>
					</div>
				{/if}
			</details>
		</div>
	{/if}

	<details
		class="section"
		open={fields.has_issue('customer_changes.') ||
			(customer !== null && !data.is_about_workload)}
	>
		<summary>More about the customer</summary>
		<div class="columns">
			<ChoiceField
				{fields}
				name="customer_changes.segment"
				label="Segment"
				choices={choices.segments}
				current={customer?.segment ?? null}
			/>
			<ChoiceField
				{fields}
				name="customer_changes.region"
				label="Region"
				choices={choices.regions}
				current={customer?.region ?? null}
			/>
			<ChoiceField
				{fields}
				name="customer_changes.industry"
				label="Industry"
				choices={choices.industries}
				current={customer?.industry ?? null}
			/>
			<TextField
				{fields}
				name="customer_changes.lifetime_value"
				label="Lifetime value ({currency})"
				current={get_amount(customer?.lifetime_value)}
			/>
		</div>
		<SetField
			{fields}
			name="customer_changes.cohorts"
			label="Cohorts"
			choices={choices.cohorts}
			current={customer?.cohorts ?? []}
		/>
		<SetField
			{fields}
			name="customer_changes.owners"
			label="Owners"
			choices={data.participants}
			current={customer_owners}
		/>
		<SetField
			{fields}
			name="customer_changes.collaborators"
			label="Collaborators"
			choices={data.participants}
			current={customer?.collaborators ?? []}
		/>
		{#if customer}
			<div class="columns">
				<TextField
					{fields}
					name="customer_changes.name"
					label="Customer’s name"
					current={customer.name}
				/>
				<TextField
					{fields}
					name="customer_changes.label"
					label="Customer’s label"
					current={customer.label}
					autocapitalize="off"
				/>
			</div>
		{/if}
	</details>

	<TextField
		{fields}
		name="valid_time"
		label="When did it happen?"
		hint="Leave this empty if it was today."
		type="date"
		is_new
	/>
	<!-- With JavaScript, this is already filled in and rarely matters. -->
	<details
		class="label"
		open={!data.form_time_zone || fields.has_issue('time_zone')}
	>
		<summary>
			Time zone{time_zone ? `: ${time_zone.replaceAll('_', ' ')}` : ''}
		</summary>
		<div class="field">
			<label for="time_zone">Your time zone</label>
			<select id="time_zone" name="time_zone" bind:value={time_zone}>
				{#if !time_zone}<option value="">Choose a time zone</option>{/if}
				{#if time_zone && !data.time_zones.includes(time_zone)}
					<option>{time_zone}</option>
				{/if}
				{#each data.time_zones as name (name)}<option>{name}</option>{/each}
			</select>
			{#if fields.get_issue('time_zone')}
				<span class="issue">{fields.get_issue('time_zone')}</span>
			{/if}
		</div>
	</details>

	{#if !is_participating}
		<label class="check">
			<input
				type="checkbox"
				name="add_author_as_collaborator"
				value="yes"
				checked={fields.get('add_author_as_collaborator', '') !== ''}
			/>
			Add me as a collaborator
		</label>
	{/if}

	<div class="actions">
		<button disabled={is_saving}>{is_saving ? 'Saving…' : 'Save event'}</button>
		<a href="/">Cancel</a>
	</div>
</form>

<style>
	.about {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: var(--space_m);
		margin-bottom: var(--space_m);
	}

	.about p {
		min-width: 0;
		margin: 0;
	}

	.about strong,
	.about small {
		display: block;
	}

	.problems {
		margin-bottom: var(--space_m);
		padding: var(--space_m);
		border: 2px solid var(--danger);
		border-radius: var(--radius);
	}

	.problems p {
		margin: 0;
	}

	.problems ul {
		margin: var(--space_s) 0 0;
		padding-inline-start: var(--space_l);
	}

	/* For a new customer, these fields depend on what the event is about. */
	form:has([name='about'][value='customer']:checked) .workload_only {
		display: none;
	}

	.actions {
		display: flex;
		align-items: center;
		gap: var(--space_l);
		margin-top: var(--space_l);
	}
</style>
