<script lang="ts">
	import { icons, type IconName } from '#lib/icons.ts';

	interface Props {
		name: IconName;
		/** What it means, if the text next to it doesn't say so already */
		label?: string;
	}
	let { name, label }: Props = $props();
</script>

<svg
	viewBox="0 0 24 24"
	role={label ? 'img' : undefined}
	aria-label={label}
	aria-hidden={label ? undefined : 'true'}
>
	{#each icons[name] as line (line)}<path d={line} />{/each}
</svg>

<style>
	/* As large as the text around it, and in the same color */
	svg {
		flex-shrink: 0;
		width: 1.25em;
		height: 1.25em;
		vertical-align: -0.25em;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.75;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
