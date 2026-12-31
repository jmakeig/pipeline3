import pg from 'pg';
import { DATABASE_URL } from '$app/env/private';
import type { PipelineApi } from './api/pipeline_api.ts';
import { create_postgres_api } from './postgres/postgres_api.ts';

const pool = new pg.Pool({
	connectionString: DATABASE_URL,
	connectionTimeoutMillis: 5_000,
});
// Without this, losing an idle connection would stop the whole server.
pool.on('error', (error) =>
	console.error('Lost an idle database connection', error),
);

/** This is the only place that chooses which implementation of the API to use. */
export const api: PipelineApi = create_postgres_api(pool);
