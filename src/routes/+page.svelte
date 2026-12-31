<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Pipeline</title>
</svelte:head>

<h1>Hello, {data.participant?.name}</h1>
<p>The workloads to work on next will be listed here.</p>
<p><a href="/events/new">Add an event</a></p>
