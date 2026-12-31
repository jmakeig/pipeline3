import pg, { type Pool, type PoolClient } from 'pg';
import { UnavailableError } from '../api/errors.ts';
import type { Issue, Result } from '../api/result.ts';

function is_unavailable(code: string): boolean {
	return (
		// Connection problems, the server shutting down, and a missing database, table, or schema
		/^(08|57P|3D000|3F000|42P01)/.test(code) ||
		['ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'ETIMEDOUT'].includes(code)
	);
}

/** Turns an exceptional error from PostgreSQL into one that callers of the API know about. */
function translate_error(error: unknown): unknown {
	if (!(error instanceof Error)) return error;
	if (
		// Both PostgreSQL and Node.js have codes for their errors.
		('code' in error &&
			typeof error.code === 'string' &&
			is_unavailable(error.code)) ||
		/timeout exceeded/.test(error.message)
	) {
		return new UnavailableError('The database is not available', {
			cause: error,
		});
	}
	return error;
}

export async function with_client<T>(
	pool: Pool,
	run: (client: PoolClient) => Promise<T>,
): Promise<T> {
	try {
		const client = await pool.connect();
		try {
			return await run(client);
		} finally {
			client.release();
		}
	} catch (error) {
		throw translate_error(error);
	}
}

/**
 * Runs everything in one transaction. Nothing is saved if the result has issues or anything fails.
 *
 * PostgreSQL can only report a broken constraint as an error. If it's one of the given constraints,
 * the input was the problem, so this returns it as an issue.
 */
export function in_transaction<Value, Input>(
	pool: Pool,
	input: Input,
	constraint_issues: Record<string, Issue>,
	run: (client: PoolClient) => Promise<Result<Value, Input>>,
): Promise<Result<Value, Input>> {
	return with_client(pool, async (client) => {
		await client.query('begin');
		try {
			const result = await run(client);
			await client.query(result.ok ? 'commit' : 'rollback');
			return result;
		} catch (error) {
			// If the connection was lost, the database has already rolled back.
			await client.query('rollback').catch(() => {});
			const issue =
				error instanceof pg.DatabaseError &&
				error.constraint &&
				constraint_issues[error.constraint];
			if (issue) return { ok: false, issues: [issue], input };
			throw error;
		}
	});
}
