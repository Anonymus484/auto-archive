import { MODULE_ID } from "./config.js";

Hooks.once("init", () => {
	game.settings.register(MODULE_ID, "playDays", {
		name: "Spieltage (Wochentage)",
		hint: "An welchen Wochentagen gespielt wird, kommagetrennt (So, Mo, Di, Mi, Do, Fr, Sa), z. B. \"Di\" oder \"Mo, Di\". Nur diese Tage zählen für das Auto-Archiv als Spieltag; Nachrichten an anderen Tagen (z. B. ein Bericht beim Vorbereiten) gehören zum vorangehenden Spieltag. Leer = jeder Tag mit Nachrichten zählt.",
		scope: "world",
		config: true,
		type: String,
		default: "Di"
	});

	game.settings.register(MODULE_ID, "keepChatSessions", {
		name: "Spieltage im Chat behalten",
		hint: "Beim Start archiviert der GM alles vor den letzten N Spieltagen (siehe \"Spieltage (Wochentage)\") automatisch in Monatsarchive (\"YYYY-MM · Monat\") und löscht es aus dem Chat. Mit Chernobyl D.I.C.E wird nur archiviert, was dessen Produktionstafel schon verbucht hat. 0 = aus.",
		scope: "world",
		config: true,
		type: Number,
		range: { min: 0, max: 30, step: 1 },
		default: 1
	});

	game.settings.register(MODULE_ID, "chatArchives", {
		scope: "world",
		config: false,
		type: Array,
		default: []
	});

	game.settings.register(MODULE_ID, "vauxImported", {
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	game.settings.register(MODULE_ID, "diceMigrated", {
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});
});
