import type { Participant } from './pipeline_api.ts';
import type { Result } from './result.ts';

/**
 * Who is signed in. This is separate from the rest of the business logic, and doesn't depend on how
 * someone proves who they are.
 */
export interface SessionApi {
	create_session(input: NewSession): Promise<Result<Session, NewSession>>;

	/** The participant who is signed in, or undefined if the session doesn't exist or has expired */
	get_session_participant(token: string): Promise<Participant | undefined>;

	/** Does nothing if the session doesn't exist. */
	delete_session(token: string): Promise<void>;
}

export interface NewSession {
	/** The ID of the participant */
	participant: string;
}

export interface Session {
	/** A secret that identifies the session. It's returned only once, to store in a cookie. */
	token: string;
	expires_at: Date;
}
