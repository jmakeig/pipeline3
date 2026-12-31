<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Pipeline</title>
</svelte:head>

<main>
	<h1>Pipeline</h1>
	<p>
		Connected to the database (schema version {data.status.schema_version ??
			'none'}).
	</p>
</main>
