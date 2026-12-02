function indexEntry(uuid) {
	if (!uuid.startsWith("Compendium.")) return null;
	const entry = foundry.utils.fromUuidSync(uuid, { strict: false });
	const documentName = entry && !entry.documentName && game.packs.get(entry.pack)?.documentName;
	return documentName ? { entry, documentName } : null;
}

const UUID_LINK = /@UUID\[([^#\]]+)(?:#[^\]]+)?\](?:\{[^}]+\})?/g;

Hooks.once("init", () => {
	const TextEditor = foundry.applications.ux.TextEditor;

	const prime = TextEditor._primeCompendiums;
	TextEditor._primeCompendiums = function(text, options) {
		const rest = text.map(t => ({ textContent: t.textContent.replace(UUID_LINK, (link, uuid) => indexEntry(uuid) ? "" : link) }));
		return prime.call(this, rest, options);
	};

	const createLink = TextEditor._createContentLink;
	TextEditor._createContentLink = async function(match, options) {
		const [type, target, hash, name] = match.slice(1, 5);
		const found = type === "UUID" && indexEntry(target);
		if (found) {
			const { entry, documentName } = found;
			const stub = { documentName, uuid: target, id: entry._id, pack: entry.pack, type: entry.type, name: entry.name };
			return foundry.utils.getDocumentClass(documentName).prototype.toAnchor.call(stub, { name, dataset: { hash } });
		}
		return createLink.call(this, match, options);
	};
});
