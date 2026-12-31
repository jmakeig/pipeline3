import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	// Each server that runs at the same time needs its own, so the tests set this. The default is
	// node_modules/.vite.
	cacheDir: process.env.VITE_CACHE_DIR,
	// This is the only port that the Codespace forwards, so fail rather than use another one.
	server: { port: 5173, strictPort: true },
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true,
			},

			adapter: adapter(),
		}),
	],
});
