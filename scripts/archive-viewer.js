import { getArchiveList, fetchArchive } from "./archive.js";

const PAGE = 50;
const MAX_HITS = 100;

const searchText = m => `${m.alias} ${m.flavor ?? ""} ${m.isContentVisible ? m.content ?? "" : ""}`
	.replace(/<[^>]*>/g, " ").toLowerCase();

async function loadArchives() {
	const entries = [...getArchiveList()].sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
	return Promise.all(entries.map(async entry => {
		try {
			const docs = [];
			let hidden = 0, invalid = 0;
			for (const data of (await fetchArchive(entry)).messages) {
				try {
					const m = new ChatMessage.implementation(data);
					if (m.visible) docs.push(m);
					else hidden++;
				} catch (err) {
					invalid++;
					console.warn(`📚 [Auto-Archiv] Archivnachricht ${data?._id} unlesbar:`, err);
				}
			}
			docs.sort((a, b) => a.timestamp - b.timestamp);
			return { entry, messages: docs, text: docs.map(searchText), hidden, invalid, failed: false };
		} catch (err) {
			console.warn(`📚 [Auto-Archiv] Archiv "${entry.title}" nicht lesbar:`, err);
			return { entry, messages: [], text: [], hidden: 0, invalid: 0, failed: true };
		}
	}));
}

async function renderMessages(messages) {
	const out = [];
	for (const m of messages) {
		try {
			out.push(await m.renderHTML({ canDelete: false }));
		} catch (err) {
			console.warn(`📚 [Auto-Archiv] Archivnachricht ${m.id} nicht darstellbar:`, err);
		}
	}
	return out;
}

class ArchiveViewer extends foundry.applications.api.ApplicationV2 {
	static DEFAULT_OPTIONS = {
		id: "auto-archive-viewer",
		classes: ["auto-archive"],
		window: { title: "📚 Chat-Archiv", icon: "fas fa-box-archive", resizable: true },
		position: { width: 820, height: 680 }
	};

	#archives = null;
	#current = null;
	#shown = 0;
	#token = 0;

	async _prepareContext() {
		this.#archives ??= await loadArchives();
		return {};
	}

	async _renderHTML() {
		const root = document.createElement("div");
		root.className = "auto-archive-body";
		root.innerHTML = `
			<aside class="auto-archive-side">
				<input type="search" class="auto-archive-search" placeholder="Alle Archive durchsuchen …">
				<ol class="auto-archive-list"></ol>
			</aside>
			<section class="auto-archive-main">
				<p class="auto-archive-info"></p>
				<ol class="auto-archive-log"></ol>
			</section>`;
		const list = root.querySelector(".auto-archive-list");
		this.#archives.forEach((a, i) => {
			const li = document.createElement("li");
			li.dataset.index = i;
			li.classList.toggle("failed", a.failed);
			li.innerHTML = `<span></span><span class="auto-archive-desc"></span>`;
			li.firstElementChild.textContent = a.entry.title ?? a.entry.location;
			li.lastElementChild.textContent = a.failed ? "nicht lesbar" : a.entry.description ?? `${a.messages.length} Nachrichten`;
			list.append(li);
		});
		return root;
	}

	_replaceHTML(result, content) {
		content.replaceChildren(result);
	}

	_onRender(context, options) {
		const el = this.element;
		el.querySelector(".auto-archive-list").addEventListener("click", ev => {
			const li = ev.target.closest("li[data-index]");
			if (!li) return;
			el.querySelector(".auto-archive-search").value = "";
			this.#showArchive(Number(li.dataset.index));
		});
		el.querySelector(".auto-archive-search").addEventListener("input",
			foundry.utils.debounce(ev => this.#search(ev.target.value), 300));
		el.querySelector(".auto-archive-log").addEventListener("click", ev => {
			if (ev.target.closest(".auto-archive-more")) return this.#loadOlder();
			const hit = ev.target.closest(".auto-archive-hit[data-index]");
			if (hit) {
				el.querySelector(".auto-archive-search").value = "";
				this.#showArchive(Number(hit.dataset.index));
			}
		});
		if (this.#archives.length) this.#showArchive(this.#current ?? 0);
		else el.querySelector(".auto-archive-info").textContent = "Noch keine Archive vorhanden.";
	}

	_onClose(options) {
		super._onClose(options);
		this.#archives = null;
		this.#current = null;
	}

	async #showArchive(index) {
		const el = this.element;
		const a = this.#archives[index];
		this.#current = index;
		this.#shown = 0;
		el.querySelectorAll(".auto-archive-list li").forEach(li => li.classList.toggle("active", Number(li.dataset.index) === index));
		el.querySelector(".auto-archive-log").replaceChildren();
		el.querySelector(".auto-archive-info").textContent = a.failed
			? `${a.entry.title}: Archiv nicht lesbar.`
			: `${a.entry.title} · ${a.messages.length} Nachrichten`
				+ (a.hidden ? ` · ${a.hidden} für dich nicht sichtbar (geflüstert)` : "")
				+ (a.invalid ? ` · ${a.invalid} unlesbar (Details in der Konsole)` : "");
		await this.#loadOlder();
	}

	async #loadOlder() {
		const token = ++this.#token;
		const a = this.#archives[this.#current];
		const end = a.messages.length - this.#shown;
		const start = Math.max(0, end - PAGE);
		const elements = await renderMessages(a.messages.slice(start, end));
		if (token !== this.#token || !this.rendered) return;
		const log = this.element.querySelector(".auto-archive-log");
		const first = this.#shown === 0;
		const before = log.scrollHeight;
		log.querySelector(".auto-archive-more")?.remove();
		log.prepend(...elements);
		this.#shown += end - start;
		if (start > 0) {
			const more = document.createElement("li");
			more.innerHTML = `<button type="button" class="auto-archive-more">Ältere laden (${start} weitere)</button>`;
			log.prepend(more);
		}
		log.scrollTop = first ? log.scrollHeight : log.scrollTop + log.scrollHeight - before;
	}

	async #search(raw) {
		const term = raw.trim().toLowerCase();
		if (term.length < 2) {
			if (this.#current !== null) this.#showArchive(this.#current);
			return;
		}
		const token = ++this.#token;
		const hits = [];
		const seen = new Set();
		this.#archives.forEach((a, index) => a.messages.forEach((m, i) => {
			if (seen.has(m.id) || !a.text[i].includes(term)) return;
			seen.add(m.id);
			hits.push({ index, m });
		}));
		hits.sort((x, y) => x.m.timestamp - y.m.timestamp);
		const shown = hits.slice(-MAX_HITS);

		const items = [];
		let last = null;
		for (const { index, m } of shown) {
			if (index !== last) {
				const head = document.createElement("li");
				head.className = "auto-archive-hit";
				head.dataset.index = index;
				head.textContent = `📁 ${this.#archives[index].entry.title} – im Archiv zeigen`;
				items.push(head);
				last = index;
			}
			items.push(...await renderMessages([m]));
		}
		if (token !== this.#token || !this.rendered) return;
		this.element.querySelectorAll(".auto-archive-list li").forEach(li => li.classList.remove("active"));
		this.element.querySelector(".auto-archive-info").textContent = `${hits.length} Treffer für „${raw.trim()}“`
			+ (hits.length > MAX_HITS ? ` – die neuesten ${MAX_HITS} angezeigt` : "");
		const log = this.element.querySelector(".auto-archive-log");
		log.replaceChildren(...items);
		log.scrollTop = log.scrollHeight;
	}
}

let viewer = null;

export function showArchiveViewer() {
	viewer ??= new ArchiveViewer();
	if (viewer.rendered) viewer.bringToFront();
	else viewer.render({ force: true });
}
