<script lang="ts">
	import { page } from '$app/state';
</script>

<svelte:head>
	<title>{page.error?.message} · Pipeline</title>
</svelte:head>

<h1>{page.status === 404 ? 'Page not found' : page.error?.message}</h1>
<p><a href="/">Go to the home page</a></p>
