<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { enhance } from '$app/forms';
	import { FormFields } from '#lib/components/form_fields.ts';
	import ChoiceField from '#lib/components/ChoiceField.svelte';
	import SetField from '#lib/components/SetField.svelte';
	import SimilarNames from '#lib/components/SimilarNames.svelte';
	import SuggestionText from '#lib/components/SuggestionText.svelte';
	import TextField from '#lib/components/TextField.svelte';
	import {
		format_date,
		format_number,
		format_time_zone,
		get_currency_symbol,
		get_day,
	} from '#lib/format.ts';
	import { get_new_event_url, get_url_name } from '#lib/urls.ts';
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

	const similar = $derived(form?.similar ?? data.similar);

	const fields = new FormFields(() => form);
	let is_saving = $state(false);
	/** A problem that isn't about what was entered, such as a lost connection */
	let failure = $state('');
	let is_signed_out = $state(false);
	let problems: HTMLElement | undefined = $state();

	// These start with what the server knows, and then change along with the fields.
	let customer_name = $derived(fields.get('customer.name', data.new_name));
	let workload_name = $derived(
		fields.get('workload.name', data.customer ? data.new_name : ''),
	);

	/** Empty until the page has loaded. The browser knows best, for example while traveling. */
	let browser_time_zone = $state('');
	$effect(() => {
		browser_time_zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
	});
	const initial_time_zone = $derived(
		fields.get('time_zone', browser_time_zone || (data.form_time_zone ?? '')),
	);
	let time_zone = $derived(initial_time_zone);

	const listed_time_zone = $derived(
		data.time_zones.find(({ id }) => id === time_zone),
	);
	// The browser can know its time zone by another name than the server does.
	const time_zone_name = $derived(
		listed_time_zone?.name ??
			(time_zone ? format_time_zone(time_zone, new Date()) : ''),
	);

	/** Empty for right now */
	const initial_date = $derived(
		fields.get(
			'valid_time',
			data.before
				? get_day(
						data.before.valid_time,
						initial_time_zone || data.before.time_zone,
					)
				: '',
		),
	);
	let date = $derived(initial_date);

	/** The events that the new one can go before. After all of them is the default. */
	const events_that_day = $derived(
		date
			? data.events.filter(
					({ valid_time }) =>
						get_day(
							valid_time,
							time_zone || data.before?.time_zone || 'UTC',
						) === date,
				)
			: [],
	);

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
		if (form?.issues.length || failure) problems?.focus();
	});

	const currency = $derived(get_currency_symbol(data.locale));

	const get_amount = (amount: number | null | undefined) =>
		typeof amount === 'number' ? format_number(amount, data.locale) : '';

	const shorten = (text: string) =>
		text.length > 60 ? `${text.slice(0, 60).trimEnd()}…` : text;

	const has_field = (name: string) =>
		/^(comment|customer|workload|customer_changes|workload_changes|valid_time|time_zone)(\.|$)/.test(
			name,
		) &&
		!['customer', 'workload', 'customer_changes', 'workload_changes'].includes(
			name,
		);
</script>

<h1><Icon name="add_event" /> Add event</h1>

<div class="about">
	<div id="about_name">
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
	</div>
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
		<SimilarNames type="customer" name={customer_name} initial={similar} />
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
					initial={similar}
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
		<!-- This saves a tap in the most common task. The description says what the event is about. -->
		<!-- svelte-ignore a11y_autofocus -->
		<textarea
			id="comment"
			name="comment"
			rows="4"
			required
			autofocus={!form && customer !== null}
			aria-invalid={fields.get_issue('comment') ? true : undefined}
			aria-describedby="about_name {fields.get_issue('comment')
				? 'comment_issue'
				: ''}"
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

	{#if data.same_as}
		<div class="field" id="valid_time">
			<strong>When did it happen?</strong>
			<div>
				At the same time as
				{data.same_as.comment
					? `“${data.same_as.comment}”`
					: 'when it was created'},
				{format_date(
					data.same_as.valid_time,
					data.locale,
					data.same_as.time_zone,
				)}. The form shows the values from then.
			</div>
			<input type="hidden" name="same_as_event" value={data.same_as.id} />
			{#if fields.get_issue('valid_time')}
				<span class="issue">{fields.get_issue('valid_time')}</span>
			{/if}
		</div>
	{:else}
		<TextField
			{fields}
			name="valid_time"
			label="When did it happen?"
			hint="Leave this empty if it was today."
			type="date"
			current={date}
			is_new
			oninput={(event) => (date = event.currentTarget.value)}
		/>
		{#if events_that_day.length > 0}
			<div class="field">
				<label for="before_event">When on that day?</label>
				{#if data.before}
					<small>The form shows the values from just before that event.</small>
				{/if}
				<select id="before_event" name="before_event">
					<option value="">After everything else that day</option>
					{#each events_that_day as { id, comment } (id)}
						<option
							value={id}
							selected={fields.get('before_event', data.before?.id ?? '') ===
								id}
						>
							Before {comment ? `“${shorten(comment)}”` : 'it was created'}
						</option>
					{/each}
				</select>
			</div>
		{/if}
	{/if}
	<!-- With JavaScript, this is already filled in and rarely matters. -->
	<details
		class="label"
		open={!data.form_time_zone || fields.has_issue('time_zone')}
	>
		<summary>
			Time zone{time_zone ? `: ${time_zone_name}` : ''}
		</summary>
		<div class="field">
			<label for="time_zone">Your time zone</label>
			<select id="time_zone" name="time_zone" bind:value={time_zone}>
				{#if !time_zone}<option value="">Choose a time zone</option>{/if}
				{#if time_zone && !listed_time_zone}
					<option value={time_zone}>{time_zone_name}</option>
				{/if}
				{#each data.time_zones as { id, name } (id)}
					<option value={id}>{name}</option>
				{/each}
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

	.about > div {
		min-width: 0;
	}

	.about p {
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
