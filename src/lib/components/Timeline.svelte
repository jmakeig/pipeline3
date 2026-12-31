<script lang="ts">
	import { describe_changes, type AttributeContext } from '#lib/attributes.ts';
	import { format_date, get_day } from '#lib/format.ts';
	import type { TimelineEvent } from '#lib/server/api/pipeline_api.ts';
	import { get_event_anchor, get_participant_url } from '#lib/urls.ts';

	interface Props {
		/** Starting with the latest */
		events: TimelineEvent[];
		context: AttributeContext;
		/** Where to add an event at the place of an existing one */
		get_add_url: (place: { before: string } | { same_as: string }) => string;
		/** The ID of the event that was just added */
		added: string | null;
	}

	let { events, context, get_add_url, added }: Props = $props();

	/** Only the day matters, so this ignores anything logged later on the same day. */
	function is_late({ valid_time, system_time, time_zone }: TimelineEvent) {
		return get_day(valid_time, time_zone) !== get_day(system_time, time_zone);
	}
</script>

<ol>
	{#each events as event (event.id)}
		<li id={get_event_anchor(event.id)} class={{ added: event.id === added }}>
			<div class="about">
				<strong>
					{format_date(event.valid_time, context.locale, event.time_zone)}
				</strong>
				<a href={get_participant_url(event.author)}>{event.author.name}</a>
				{#if is_late(event)}
					<small>
						logged
						{format_date(event.system_time, context.locale, event.time_zone)}
					</small>
				{/if}
			</div>
			<p class="comment">{event.comment ?? 'Created'}</p>
			{#each describe_changes(event.changes, context) as { name, text } (name)}
				<div class="change"><strong>{name}:</strong> {text}</div>
			{/each}
			<details>
				<summary>Add an event here</summary>
				<ul class="plain">
					<li>
						<a href={get_add_url({ before: event.id })}>
							Something happened before this
						</a>
					</li>
					<li>
						<a href={get_add_url({ same_as: event.id })}>
							Change what was true at this time
						</a>
					</li>
				</ul>
			</details>
		</li>
	{/each}
</ol>

<style>
	ol {
		display: grid;
		gap: var(--space_s);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	ol > li {
		padding: var(--space_m) var(--space_m) var(--space_s);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
	}

	ol > li:target,
	.added {
		border-color: var(--accent);
		box-shadow: inset 4px 0 var(--accent);
	}

	.about {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: var(--space_s);
	}

	.comment {
		margin-block: var(--space_xs);
		white-space: pre-line;
	}

	.change {
		font-size: var(--text_s);
	}

	summary {
		color: var(--text_muted);
		font-size: var(--text_s);
		font-weight: 400;
	}

	details li {
		padding-bottom: var(--space_s);
	}
</style>
