type Listener = (topic: string) => void;

const globalForEvents = globalThis as typeof globalThis & {
	__ueUserEventListeners?: Map<number, Set<Listener>>;
};

function getListeners(): Map<number, Set<Listener>> {
	return (globalForEvents.__ueUserEventListeners ??= new Map());
}

/** Subscribes to real-time invalidation events for a user; returns an unsubscribe callback. */
export function subscribeUserEvents(userId: number, listener: Listener): () => void {
	const map = getListeners();
	let set = map.get(userId);
	if (!set) {
		set = new Set();
		map.set(userId, set);
	}
	set.add(listener);
	return () => {
		set.delete(listener);
		if (set.size === 0) map.delete(userId);
	};
}

/** Notifies all open sessions/devices for a user that their shell state (rolls, projects, etc.) changed. */
export function emitUserEvent(userId: number, topic = 'shell'): void {
	const set = getListeners().get(userId);
	if (!set) return;
	for (const listener of set) {
		try {
			listener(topic);
		} catch {
			// ignore closed stream listeners
		}
	}
}
