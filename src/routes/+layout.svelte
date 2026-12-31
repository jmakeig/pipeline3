<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import favicon from '#lib/assets/favicon.svg';
	import {
		time_zone_cookie,
		time_zone_cookie_max_age,
	} from '#lib/time_zone.ts';
	import TypeAhead from '#lib/components/TypeAhead.svelte';
	import {
		get_customer_url,
		get_participant_url,
		get_search_url,
		get_workload_url,
	} from '#lib/urls.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const search_text = $derived(
		page.url.pathname === '/search'
			? (page.url.searchParams.get('q') ?? '')
			: '',
	);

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
		<a class="report" href="/reports/velocity">Velocity</a>
		<search>
			<form action="/search">
				<!-- Starts over on each page, with the text that the results are for. -->
				{#key page.url.pathname + search_text}
					<TypeAhead
						name="q"
						label="Search"
						text={search_text}
						types={['customer', 'workload']}
						is_best_first
						is_compact
						get_url={(suggestion) =>
							suggestion.type === 'customer'
								? get_customer_url(suggestion.customer)
								: get_workload_url(
										suggestion.workload.customer,
										suggestion.workload,
									)}
						get_last_option={(text) => ({
							text: `All results for “${text}”`,
							url: get_search_url(text),
						})}
					/>
				{/key}
			</form>
		</search>
		<form class="account" method="post" action="/sign-out">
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
	header {
		flex-wrap: wrap;
	}

	/* On a phone, these are a row of their own. */
	search,
	.report {
		order: 1;
	}

	search {
		flex: 1 1 60%;
	}

	@media (min-width: 48rem) {
		search,
		.report {
			order: 0;
		}

		search {
			flex: 1 1 0;
			max-width: 30rem;
		}
	}

	.account {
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

	.account {
		margin-inline-start: auto;
	}

	.add {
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
