/**
 * Join one or more optional ID tokens into an `aria-describedby` / `aria-labelledby` string.
 * Returns `undefined` when no truthy IDs remain so the attribute is omitted from the DOM.
 */
export function joinIds(...ids: Array<string | false | null | undefined>): string | undefined {
	const tokens = ids.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
	return tokens.length > 0 ? tokens.join(' ') : undefined;
}

/**
 * Find the next enabled index starting from `startIndex` stepping by `step` (+1 or -1).
 * Returns `-1` when `length <= 0` or every item is disabled.
 */
export function nextEnabledIndex(
	length: number,
	startIndex: number,
	step: 1 | -1,
	isDisabled: (index: number) => boolean = () => false,
	loop = true
): number {
	if (length <= 0) return -1;
	for (let offset = 1; offset <= length; offset++) {
		const raw = startIndex + step * offset;
		if (!loop && (raw < 0 || raw >= length)) return -1;
		const idx = ((raw % length) + length) % length;
		if (!isDisabled(idx)) return idx;
	}
	return -1;
}

/** Return the first non-disabled index in `[0, length)`, or `-1` if none. */
export function firstEnabledIndex(
	length: number,
	isDisabled: (index: number) => boolean = () => false
): number {
	for (let i = 0; i < length; i++) {
		if (!isDisabled(i)) return i;
	}
	return -1;
}

/** Return the last non-disabled index in `[0, length)`, or `-1` if none. */
export function lastEnabledIndex(
	length: number,
	isDisabled: (index: number) => boolean = () => false
): number {
	for (let i = length - 1; i >= 0; i--) {
		if (!isDisabled(i)) return i;
	}
	return -1;
}

/** Query enabled interactive elements within `container` matching `selector`. */
export function getEnabledElements(
	container: HTMLElement | null | undefined,
	selector: string
): HTMLElement[] {
	if (!container) return [];
	return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
		(el) =>
			!el.hasAttribute('disabled') &&
			el.getAttribute('aria-disabled') !== 'true' &&
			!el.hasAttribute('hidden')
	);
}
