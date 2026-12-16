let previousPath: string | null = null;
let currentPath: string | null = null;
let lastAction: string | null = null;
let initialized = false;
const reportedKeys = new Set<string>();

export function initCrashTracker(): () => void {
	if (typeof window === 'undefined' || initialized) return () => {};
	initialized = true;
	currentPath = window.location.pathname + window.location.search;

	const onClick = (e: MouseEvent) => {
		const target = e.target as HTMLElement | null;
		const actionable = target?.closest('a, button, [role="button"], input[type="submit"]');
		if (!actionable) return;
		const label =
			actionable.getAttribute('aria-label') ||
			actionable.textContent?.trim().replace(/\s+/g, ' ').slice(0, 60) ||
			actionable.tagName.toLowerCase();
		const href = actionable.getAttribute('href');
		lastAction = href ? `click ${label} (${href})` : `click ${label}`;
	};

	const onSubmit = (e: SubmitEvent) => {
		const form = e.target as HTMLFormElement | null;
		const action = form?.getAttribute('action') || window.location.pathname;
		lastAction = `submit ${action}`;
	};

	const onError = (e: ErrorEvent) => {
		void reportCrash({
			status: 500,
			message: e.message || 'Unhandled runtime error',
			path: window.location.pathname + window.location.search,
			stack: e.error instanceof Error ? e.error.stack : null
		});
	};

	const onRejection = (e: PromiseRejectionEvent) => {
		const msg =
			e.reason instanceof Error
				? e.reason.message
				: typeof e.reason === 'string'
					? e.reason
					: 'Unhandled promise rejection';
		void reportCrash({
			status: 500,
			message: msg,
			path: window.location.pathname + window.location.search,
			stack: e.reason instanceof Error ? e.reason.stack : null
		});
	};

	window.addEventListener('click', onClick, true);
	window.addEventListener('submit', onSubmit, true);
	window.addEventListener('error', onError);
	window.addEventListener('unhandledrejection', onRejection);

	return () => {
		window.removeEventListener('click', onClick, true);
		window.removeEventListener('submit', onSubmit, true);
		window.removeEventListener('error', onError);
		window.removeEventListener('unhandledrejection', onRejection);
		initialized = false;
	};
}

export function trackNavigation(fromPath: string | null, toPath: string): void {
	if (fromPath && fromPath !== toPath) {
		previousPath = fromPath;
	} else if (currentPath && currentPath !== toPath) {
		previousPath = currentPath;
	}
	currentPath = toPath;
}

export async function reportCrash(input: {
	status: number;
	message: string;
	path: string;
	stack?: string | null;
}): Promise<void> {
	if (typeof window === 'undefined') return;
	const key = `${input.status}:${input.path}:${input.message}`;
	if (reportedKeys.has(key)) return;
	reportedKeys.add(key);

	try {
		await fetch('/api/telemetry/crash', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			keepalive: true,
			body: JSON.stringify({
				status: input.status,
				message: input.message,
				path: input.path,
				previousPath: previousPath ?? (document.referrer || null),
				action: lastAction ?? 'direct navigation',
				stack: input.stack ?? null
			})
		});
	} catch {
		// never throw from telemetry
	}
}
