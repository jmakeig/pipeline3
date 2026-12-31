import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { create_database } from '../scripts/create_database.ts';

export interface TestDatabase {
	pool: pg.Pool;
	url: string;
	drop(): Promise<void>;
}

/** Creates an empty database for one test file, so that test files can run at the same time. */
export async function create_test_database(): Promise<TestDatabase> {
	if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
	const name = `pipeline_test_${randomUUID().replaceAll('-', '')}`;
	const admin_url = new URL(process.env.DATABASE_URL);
	admin_url.pathname = '/postgres';
	const test_url = new URL(admin_url);
	test_url.pathname = `/${name}`;

	const admin = new pg.Client({ connectionString: admin_url.href });
	await admin.connect();
	await create_database(admin, name);
	const pool = new pg.Pool({ connectionString: test_url.href });
	return {
		pool,
		url: test_url.href,
		async drop() {
			await pool.end();
			await admin.query(`drop database ${name}`);
			await admin.end();
		},
	};
}
