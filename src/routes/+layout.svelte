<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import favicon from '#lib/assets/favicon.svg';
	import {
		time_zone_cookie,
		time_zone_cookie_max_age,
	} from '#lib/time_zone.ts';
	import { get_participant_url } from '#lib/urls.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	$effect(() => {
		// The server can't know the time zone otherwise. It's used from the next page on.
		const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
		document.cookie = `${time_zone_cookie}=${encodeURIComponent(timeZone)}; path=/; max-age=${time_zone_cookie_max_age}; samesite=lax`;
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<a class="skip_link" href="#main">Skip to content</a>

<header>
	<a class="home" href="/">Pipeline</a>
	{#if data.participant}
		<!-- Pages about a customer or workload fill it in. -->
		<a class="add" href={page.data.add_event_url ?? '/events/new'}>Add event</a>
		<form method="post" action="/sign-out">
			<a class="participant" href={get_participant_url(data.participant)}>
				{data.participant.name}
			</a>
			<button class="quiet">Sign out</button>
		</form>
	{/if}
</header>

<main id="main" tabindex="-1">
	{@render children()}
</main>

<style>
	header form {
		display: flex;
		align-items: center;
		gap: var(--space_s);
		min-width: 0;
	}

	.home {
		color: inherit;
		font-size: var(--text_l);
		font-weight: 700;
		text-decoration: none;
	}

	.add {
		margin-inline-end: auto;
		white-space: nowrap;
	}

	.participant {
		color: inherit;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.skip_link {
		position: absolute;
		left: var(--space_m);
		z-index: 1;
		padding: var(--space_s) var(--space_m);
		background: var(--surface);
		transform: translateY(-200%);
	}

	.skip_link:focus {
		transform: none;
	}
</style>
