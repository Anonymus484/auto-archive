import { MODULE_ID, archiveLog } from "./config.js";
import { isActiveGM } from "./primary.js";

const VAUX = "vauxs-archives";
const DICE = "chernobyl-dice";
const ARCHIVES = "chatArchives";

export const getArchiveList = () => game.settings.get(MODULE_ID, ARCHIVES) ?? [];

async function archiveGate() {
	const gates = [];
	Hooks.callAll(`${MODULE_ID}.gate`, gates);
	return Math.min(Infinity, ...await Promise.all(gates));
}

export async function fetchArchive(entry) {
	const res = await fetch(foundry.utils.getRoute(entry.location));
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const { data, messages = [] } = await res.json();
	return { data, messages };
}

function readStored(module, key) {
	const doc = game.settings.storage.get("world").find(s => s.key === `${module}.${key}`);
	if (!doc) return undefined;
	try {
		const raw = doc._source.value;
		return typeof raw === "string" ? JSON.parse(raw) : raw;
	} catch {
		return undefined;
	}
}

function readVauxList() {
	const list = readStored(VAUX, "archives");
	return Array.isArray(list) ? list : [];
}

export async function migrateDiceArchives() {
	if (!isActiveGM() || game.settings.get(MODULE_ID, "diceMigrated")) return;
	const old = readStored(DICE, ARCHIVES);
	const own = getArchiveList();
	const known = new Set(own.map(a => a.id));
	const missing = (Array.isArray(old) ? old : []).filter(a => a?.id && a.location && !known.has(a.id));
	if (missing.length) await game.settings.set(MODULE_ID, ARCHIVES, [...own, ...missing]);
	if (readStored(DICE, "vauxImported") === true) await game.settings.set(MODULE_ID, "vauxImported", true);
	for (const key of ["playDays", "keepChatSessions"]) {
		const value = readStored(DICE, key);
		if (value !== undefined && readStored(MODULE_ID, key) === undefined) await game.settings.set(MODULE_ID, key, value);
	}
	await game.settings.set(MODULE_ID, "diceMigrated", true);
	if (missing.length) archiveLog(`${missing.length} Archiv(e) aus Chernobyl D.I.C.E übernommen.`);
}

export async function migrateVauxArchives() {
	if (!isActiveGM() || game.settings.get(MODULE_ID, "vauxImported")) return;
	const own = getArchiveList();
	const known = new Set(own.map(a => a.id));
	const missing = readVauxList().filter(a => a?.id && a.location && !known.has(a.id));
	if (missing.length) await game.settings.set(MODULE_ID, ARCHIVES, [...own, ...missing]);
	await game.settings.set(MODULE_ID, "vauxImported", true);
	if (missing.length) archiveLog(`${missing.length} Archiv(e) aus Vaux's Archives übernommen.`);
}

const pad = n => String(n).padStart(2, "0");
const dayKey = ts => { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const monthKey = ts => dayKey(ts).slice(0, 7);
const fmtDay = ts => new Date(ts).toLocaleDateString("de-DE");
const WEEKDAYS = ["so", "mo", "di", "mi", "do", "fr", "sa"];

function parsePlayDays() {
	const raw = String(game.settings.get(MODULE_ID, "playDays") ?? "").toLowerCase();
	const days = raw.split(/[,;\s]+/).map(s => WEEKDAYS.indexOf(s.slice(0, 2))).filter(i => i >= 0);
	return days.length ? new Set(days) : null;
}

function monthTitle(key, ts) {
	return `${key} · ${new Date(ts).toLocaleDateString("de-DE", { month: "long", year: "numeric" })}`;
}

async function ensureArchiveFolder(folder) {
	const { FilePicker } = foundry.applications.apps;
	const parent = folder.split("/").slice(0, -1).join("/");
	const { dirs = [] } = await FilePicker.browse("data", parent);
	if (!dirs.includes(folder)) await FilePicker.createDirectory("data", folder);
}

async function writeMonthArchive(key, messages) {
	const folder = `worlds/${game.world.id}/chat-archives`;
	const id = foundry.utils.randomID();
	const data = {
		id,
		title: monthTitle(key, messages[0].timestamp),
		description: `${messages.length} Nachrichten · ${fmtDay(messages[0].timestamp)} – ${fmtDay(messages.at(-1).timestamp)}`,
		location: `${folder}/${id}.json`,
		timestamp: messages[0].timestamp
	};
	const file = new File([JSON.stringify({ data, messages }, null, " ")], `${id}.json`, { type: "application/json" });
	await ensureArchiveFolder(folder);
	const res = await foundry.applications.apps.FilePicker.upload("data", folder, file, {}, { notify: false });
	if (res?.status !== "success") throw new Error(`Upload ${key} fehlgeschlagen`);
	data.location = res.path;
	const back = await (await fetch(`${foundry.utils.getRoute(res.path)}?v=${Date.now()}`)).json();
	const ok = back.messages?.length === messages.length && back.messages.every((m, i) => m._id === messages[i]._id);
	if (!ok) throw new Error(`Gegenprobe ${key} fehlgeschlagen`);
	return data;
}

export async function autoArchiveChat({ manual = false } = {}) {
	if (manual ? !game.user.isGM : !isActiveGM()) return;
	const setting = game.settings.get(MODULE_ID, "keepChatSessions");
	if (!setting && !manual) return;
	const keep = Math.max(1, setting);
	const nothing = () => { if (manual) ui.notifications.info(`Auto-Archiv: Nichts zu archivieren - im Chat sind außer heute höchstens ${keep} Spieltag(e).`); };

	const processed = await archiveGate();

	const playDays = parsePlayDays();
	const today = dayKey(Date.now());
	const sessions = [...new Set(game.messages
		.filter(m => !playDays || playDays.has(new Date(m.timestamp).getDay()))
		.map(m => dayKey(m.timestamp)))].filter(d => d < today).sort();
	if (sessions.length <= keep) return nothing();
	const cutoff = sessions[sessions.length - keep];
	const oldSessions = sessions.slice(0, -keep);
	const toArchive = game.messages.filter(m => dayKey(m.timestamp) < cutoff && m.timestamp <= processed);
	if (toArchive.length === 0) return nothing();

	const byMonth = {};
	for (const m of toArchive) (byMonth[monthKey(m.timestamp)] ??= []).push(m.toObject());

	try {
		let registry = [...getArchiveList()];
		for (const [key, fresh] of Object.entries(byMonth)) {
			const existing = registry.find(a => a.title?.startsWith(`${key} ·`));
			const merged = new Map();
			if (existing) {
				const old = await fetchArchive(existing);
				for (const m of old.messages) merged.set(m._id, m);
			}
			for (const m of fresh) merged.set(m._id, m);
			const messages = [...merged.values()].sort((a, b) => a.timestamp - b.timestamp);
			const entry = await writeMonthArchive(key, messages);
			registry = [...registry.filter(a => a !== existing), entry];
		}
		await game.settings.set(MODULE_ID, ARCHIVES, registry);
		await ChatMessage.deleteDocuments(toArchive.map(m => m.id));
	} catch (err) {
		archiveLog(`Auto-Archiv abgebrochen, Chat unverändert: ${err.message}`, "error");
		ui.notifications.error(`Auto-Archiv abgebrochen (${err.message}). Der Chat wurde nicht verändert.`);
		return;
	}

	const msg = `${toArchive.length} Nachrichten aus ${oldSessions.length} Spieltag(en) archiviert (${oldSessions[0]} – ${oldSessions.at(-1)}); im Chat bleibt alles ab ${cutoff}.`;
	archiveLog(msg);
	ui.notifications.info(`Auto-Archiv: ${msg}`);
}
