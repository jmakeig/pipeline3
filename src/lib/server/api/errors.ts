// Thrown only for exceptional problems. Invalid input is returned in a Result instead.

/** The database can't be reached or isn't set up. */
export class UnavailableError extends Error {
	override name = 'UnavailableError';
}
