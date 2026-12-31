export interface Issue {
	/** Where the problem is, e.g. "comment" or "workload_changes.size" */
	field: string;
	message: string;
}

/**
 * What a function returns when its input might not be valid. Problems with the input are expected, so
 * they're returned rather than thrown: all of them together, along with the input as it was given.
 */
export type Result<Value, Input> =
	{ ok: true; value: Value } | { ok: false; issues: Issue[]; input: Input };
