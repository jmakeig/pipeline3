import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	DATABASE_URL: {
		description: 'The connection string for the PostgreSQL database',
		schema: (value) => {
			if (!value)
				throw new Error(
					'DATABASE_URL must be set. For local development, copy .env.example to .env.',
				);
			return value;
		},
	},
});
