import { createHash, randomBytes } from 'node:crypto';
import type { Pool } from 'pg';
import { is_id } from '../api/labels.ts';
import type { Participant } from '../api/pipeline_api.ts';
import type { SessionApi } from '../api/session_api.ts';
import { with_client } from './database.ts';

const session_days = 30;

/** Only the hash is stored, so reading the table isn't enough to sign in as someone. */
function to_hash(token: string): Buffer {
	return createHash('sha256').update(token).digest();
}

export function create_postgres_session_api(pool: Pool): SessionApi {
	return {
		create_session: (input) =>
			with_client(pool, async (client) => {
				const token = randomBytes(32).toString('base64url');
				await client.query(
					'delete from auth.session where expires_at <= now()',
				);
				const { rows } = is_id(input.participant)
					? await client.query<{ expires_at: Date }>(
							`insert into auth.session (session, participant, expires_at)
								select $1, participant, now() + make_interval(days => $3)
								from pipeline.participant where participant = $2
								returning expires_at`,
							[to_hash(token), input.participant, session_days],
						)
					: { rows: [] };
				if (!rows[0]) {
					const issue = {
						field: 'participant',
						message: 'Choose someone from the list',
					};
					return { ok: false, issues: [issue], input };
				}
				return {
					ok: true,
					value: { token, expires_at: rows[0].expires_at },
				};
			}),

		get_session_participant: (token) =>
			with_client(pool, async (client) => {
				const { rows } = await client.query<Participant>(
					`select p.participant as id, p.email, p.label, p.name
						from auth.session s join pipeline.participant p using (participant)
						where s.session = $1 and s.expires_at > now()`,
					[to_hash(token)],
				);
				return rows[0];
			}),

		delete_session: (token) =>
			with_client(pool, async (client) => {
				await client.query('delete from auth.session where session = $1', [
					to_hash(token),
				]);
			}),
	};
}
