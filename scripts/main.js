import "./settings.js";
import "./content-links.js";
import { archiveLog } from "./config.js";
import { autoArchiveChat, migrateDiceArchives, migrateVauxArchives } from "./archive.js";
import { claimPrimaryTab } from "./primary.js";
import { migrateOldId } from "./old-id.js";
import { showArchiveViewer } from "./archive-viewer.js";

Hooks.on("renderChatInput", (app, parts) => {
	const chatControls = parts["#chat-controls"];
	if (!chatControls) return;
	const button = (icon, label, onClick) => {
		const b = document.createElement("button");
		b.type = "button";
		b.className = `ui-control icon fa-solid ${icon}`;
		b.dataset.tooltip = "";
		b.setAttribute("aria-label", label);
		b.addEventListener("click", onClick);
		return b;
	};
	const readButton = () => button("fa-book-open", "Chat-Archiv lesen und durchsuchen", () => showArchiveViewer());
	let controls = chatControls.querySelector(".control-buttons");
	if (!controls) {
		controls = document.createElement("div");
		controls.className = "control-buttons";
		controls.append(readButton());
		chatControls.append(controls);
	}
	if (!game.user.isGM) controls.hidden = !parts["#chat-notifications"]?.querySelector(".chat-log")?.hidden;
	controls.querySelector('[data-action="export"]')?.replaceWith(readButton());
	controls.querySelector('[data-action="flush"]')
		?.replaceWith(button("fa-box-archive", "Ältere Spieltage jetzt archivieren", () => autoArchiveChat({ manual: true })));
});

Hooks.once("ready", async () => {
	await claimPrimaryTab();
	migrateOldId()
		.then(() => migrateDiceArchives())
		.then(() => migrateVauxArchives())
		.then(() => autoArchiveChat())
		.catch(err => archiveLog(`Übernahme der Altarchive fehlgeschlagen, Auto-Archiv übersprungen: ${err.message}`, "error"));
});
