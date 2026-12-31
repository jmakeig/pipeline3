/**
 * For something that has to exist, such as what an ID from the database refers to. If it doesn't,
 * that's a mistake in the code, so this says what's missing instead of failing somewhere else later.
 */
export function require_value<Value>(
	value: Value | null | undefined,
	description: string,
): Value {
	if (value === null || value === undefined) {
		throw new Error(`Missing ${description}`);
	}
	return value;
}
