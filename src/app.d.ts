// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
import type { Participant } from '#lib/server/api/pipeline_api.ts';

declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			/** Who is signed in. Only the sign-in and sign-out pages can be opened without this. */
			participant?: Participant;
			/** How to write dates and numbers, e.g. "en-US" */
			locale: string;
		}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
