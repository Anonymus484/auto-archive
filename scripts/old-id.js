import { MODULE_ID, OLD_MODULE_ID, archiveLog } from "./config.js";
import { isActiveGM } from "./primary.js";

export async function migrateOldId() {
	if (!isActiveGM()) return;
	const world = game.settings.storage.get("world");
	const have = new Set(world.map(s => s.key));
	const prefix = `${OLD_MODULE_ID}.`;
	const data = world.filter(s => s.key.startsWith(prefix))
		.map(s => ({ key: `${MODULE_ID}.${s.key.slice(prefix.length)}`, value: s._source.value }))
		.filter(d => !have.has(d.key));
	if (!data.length) return;
	await foundry.documents.Setting.createDocuments(data);
	archiveLog(`${data.length} Einstellungen von ${OLD_MODULE_ID} übernommen: ${data.map(d => d.key).join(", ")}`);
}
