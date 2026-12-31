import type { FormValues } from '#lib/server/forms/event_form.ts';
import type { Issue } from '#lib/server/api/result.ts';

/** What a form shows: at first the current values, and after a problem whatever was entered */
export class FormFields {
	#get_result: () => { issues: Issue[]; values?: FormValues } | null;

	/** This takes a function so that fields update when the result does. */
	constructor(
		get_result: () => { issues: Issue[]; values?: FormValues } | null,
	) {
		this.#get_result = get_result;
	}

	get(name: string, current: string): string {
		return this.#get_result()?.values?.[name]?.[0] ?? current;
	}

	get_all(name: string, current: string[]): string[] {
		const values = this.#get_result()?.values;
		// Nothing is submitted for a list without any selected items.
		return values ? (values[name] ?? []) : current;
	}

	get_issue(name: string): string | undefined {
		return this.#get_result()?.issues.find(({ field }) => field === name)
			?.message;
	}

	/** Whether any field whose name starts like this has a problem */
	has_issue(...prefixes: string[]): boolean {
		return (this.#get_result()?.issues ?? []).some(({ field }) =>
			prefixes.some((prefix) => field.startsWith(prefix)),
		);
	}
}
