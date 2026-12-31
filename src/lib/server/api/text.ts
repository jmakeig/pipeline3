/**
 * Text as it's saved and searched for. Unicode has more than one way to write some letters, such as
 * "é", which look the same but wouldn't match.
 */
export function clean_text(text: string): string {
	return text.trim().normalize('NFC');
}
