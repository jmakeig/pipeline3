<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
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

	const pages = [
		{ url: '/customers', name: 'Customers', icon: 'customer' },
		{ url: '/workloads', name: 'Workloads', icon: 'workload' },
		{ url: '/reports/velocity', name: 'Velocity', icon: 'velocity' },
	] as const;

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
	<a class="home" href="/"><Icon name="pipeline" /><span>Pipeline</span></a>
	{#if data.participant}
		<!-- Pages about a customer or workload fill it in. -->
		<a class="add" href={page.data.add_event_url ?? '/events/new'}>
			<span class="icon"><Icon name="add_event" /></span>
			Add event
		</a>
		<nav aria-label="Main">
			{#each pages as { url, name, icon } (url)}
				<a
					href={url}
					aria-current={page.url.pathname === url ? 'page' : undefined}
				>
					<Icon name={icon} />
					{name}
				</a>
			{/each}
		</nav>
		<search>
			<form action="/search">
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
			</form>
		</search>
		<form class="account" method="post" action="/sign-out">
			<a class="participant" href={get_participant_url(data.participant)}>
				<Icon name="participant" />
				<span>{data.participant.name}</span>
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

	/* On a narrow screen, each of these is a row of its own. */
	nav,
	search {
		order: 1;
		flex-basis: 100%;
	}

	nav {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space_xs) var(--space_m);
	}

	nav a[aria-current] {
		color: inherit;
		font-weight: 600;
		text-decoration: none;
	}

	@media (min-width: 64rem) {
		nav,
		search {
			order: 0;
		}

		nav {
			flex-basis: auto;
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
		min-width: 0;
	}

	.participant span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* On a phone, there's no space for both the icons and the text of these. */
	@media (width < 48rem) {
		.add .icon {
			display: none;
		}

		.home {
			font-size: 1.5rem;
		}

		/* Still there for screen readers */
		.home span {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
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
