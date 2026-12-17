import { appendFile, mkdir, open, rename, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { format } from 'node:util';

/**
 * the site's own server log, for admins at /admin/logs. it copies what the site writes with
 * console.* (and server errors from handleError) into memory and, when APP_LOG_DIR is set,
 * into APP_LOG_DIR/app-log.jsonl so it survives restarts. only this app's output: nothing
 * else on the machine, and secrets are scrubbed before a line is kept.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
	/** iso time */
	at: string;
	level: LogLevel;
	text: string;
}

const MEMORY_LINES = 2000;
/** one entry longer than this gets cut. a stack trace fits */
const MAX_TEXT = 8000;
/** the file is moved to app-log.1.jsonl past this, and the old .1 is dropped */
const MAX_FILE_BYTES = 5 * 1024 * 1024;
/** how much of the end of the file a page load reads */
const READ_TAIL_BYTES = 2 * 1024 * 1024;

const FILE_NAME = 'app-log.jsonl';

interface Store {
	installed: boolean;
	memory: LogEntry[];
	secrets: string[];
	writeChain: Promise<void>;
	writesSinceSizeCheck: number;
	dirReady: boolean;
}

const store: Store = ((globalThis as { __ueAppLog?: Store }).__ueAppLog ??= {
	installed: false,
	memory: [],
	secrets: [],
	writeChain: Promise.resolve(),
	writesSinceSizeCheck: 0,
	dirReady: false
});

function logDir(): string | null {
	const dir = process.env.APP_LOG_DIR?.trim();
	return dir ? dir : null;
}

/** env values that must never show up in a log line */
const SECRET_KEY = /SECRET|TOKEN|KEY|PASSWORD|DATABASE_URL|PRIVATE/i;

function collectSecrets(): string[] {
	const values = new Set<string>();
	for (const [key, value] of Object.entries(process.env)) {
		if (!value || !SECRET_KEY.test(key)) continue;
		const trimmed = value.trim();
		// short values would blank out ordinary words
		if (trimmed.length >= 8) values.add(trimmed);
	}
	// longest first, so a secret that contains another is hidden whole
	return [...values].sort((a, b) => b.length - a.length);
}

/** things that look like credentials even when they aren't in the env */
const SECRET_SHAPES: [RegExp, string][] = [
	[/\bxox[abposr]-[A-Za-z0-9-]{10,}/g, 'xox?-[hidden]'],
	[/\bxapp-[A-Za-z0-9-]{10,}/g, 'xapp-[hidden]'],
	[/\bsk_[a-z]+_[A-Za-z0-9]{8,}/g, 'sk_[hidden]'],
	[/\bgh[pousr]_[A-Za-z0-9]{20,}/g, 'gh_[hidden]'],
	[/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1[hidden]'],
	// the password in a connection string like postgresql://user:pass@host
	[/(\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:)[^\s@/]+@/gi, '$1[hidden]@']
];

export function scrub(text: string, secrets: readonly string[] = store.secrets): string {
	let out = text;
	for (const secret of secrets) out = out.split(secret).join('[hidden]');
	for (const [shape, replacement] of SECRET_SHAPES) out = out.replace(shape, replacement);
	return out;
}

function makeEntry(level: LogLevel, args: unknown[]): LogEntry {
	let text = scrub(format(...args));
	if (text.length > MAX_TEXT) text = `${text.slice(0, MAX_TEXT)}… (cut, ${text.length} chars)`;
	return { at: new Date().toISOString(), level, text };
}

async function writeToFile(dir: string, entry: LogEntry): Promise<void> {
	if (!store.dirReady) {
		await mkdir(dir, { recursive: true });
		store.dirReady = true;
	}
	const file = join(dir, FILE_NAME);
	store.writesSinceSizeCheck += 1;
	if (store.writesSinceSizeCheck >= 100) {
		store.writesSinceSizeCheck = 0;
		const size = await stat(file).then(
			(s) => s.size,
			() => 0
		);
		if (size > MAX_FILE_BYTES) await rename(file, join(dir, 'app-log.1.jsonl'));
	}
	await appendFile(file, `${JSON.stringify(entry)}\n`, { mode: 0o600 });
}

/** keeps one entry. never throws, and never logs through console (that would loop) */
export function record(level: LogLevel, ...args: unknown[]): void {
	let entry: LogEntry;
	try {
		entry = makeEntry(level, args);
	} catch {
		return;
	}
	store.memory.push(entry);
	if (store.memory.length > MEMORY_LINES)
		store.memory.splice(0, store.memory.length - MEMORY_LINES);

	const dir = logDir();
	if (!dir) return;
	// one write at a time, so lines stay in order
	store.writeChain = store.writeChain.then(() => writeToFile(dir, entry)).catch(() => undefined);
}

/** copies console.* into the log. safe to call more than once */
export function installAppLog(): void {
	if (store.installed) return;
	store.installed = true;
	store.secrets = collectSecrets();

	const levels: [keyof Console & ('debug' | 'log' | 'info' | 'warn' | 'error'), LogLevel][] = [
		['debug', 'debug'],
		['log', 'info'],
		['info', 'info'],
		['warn', 'warn'],
		['error', 'error']
	];
	for (const [method, level] of levels) {
		const original = console[method].bind(console);
		console[method] = (...args: unknown[]) => {
			original(...args);
			record(level, ...args);
		};
	}
}

function isEntry(value: unknown): value is LogEntry {
	const v = value as LogEntry;
	return (
		typeof v === 'object' &&
		v !== null &&
		typeof v.at === 'string' &&
		typeof v.text === 'string' &&
		(v.level === 'debug' || v.level === 'info' || v.level === 'warn' || v.level === 'error')
	);
}

async function readFileTail(dir: string): Promise<LogEntry[] | null> {
	const file = join(dir, FILE_NAME);
	let handle;
	try {
		handle = await open(file, 'r');
	} catch {
		return null;
	}
	try {
		const { size } = await handle.stat();
		const start = Math.max(0, size - READ_TAIL_BYTES);
		const buffer = Buffer.alloc(size - start);
		await handle.read(buffer, 0, buffer.length, start);
		const lines = buffer.toString('utf8').split('\n');
		// the first line is probably cut in half when we didnt start at 0
		if (start > 0) lines.shift();
		const entries: LogEntry[] = [];
		for (const line of lines) {
			if (!line) continue;
			try {
				const parsed: unknown = JSON.parse(line);
				if (isEntry(parsed)) entries.push(parsed);
			} catch {
				// a line cut by a crash mid-write
			}
		}
		return entries;
	} finally {
		await handle.close();
	}
}

/** oldest first. from the file when there is one (it has earlier runs too), else from memory */
export async function readAppLog(): Promise<LogEntry[]> {
	const dir = logDir();
	if (dir) {
		await store.writeChain;
		const fromFile = await readFileTail(dir);
		if (fromFile) return fromFile;
	}
	return [...store.memory];
}
