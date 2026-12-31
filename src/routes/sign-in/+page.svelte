<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Sign in · Pipeline</title>
</svelte:head>

<h1>Sign in</h1>
<p>Choose who to be. This page is only for development.</p>

{#each form?.issues ?? [] as { message }}
	<p class="issue" role="alert">{message}</p>
{/each}

<form method="post" {@attach enhance()}>
	<ul class="plain">
		{#each data.participants as { id, name, email } (id)}
			<li>
				<button class="choice" name="participant" value={id}>
					<strong>{name}</strong>
					<small>{email}</small>
				</button>
			</li>
		{:else}
			<li>
				There are no participants yet. Run <code>npm run db:rebuild</code> to load
				the sample data.
			</li>
		{/each}
	</ul>
</form>
