# Auto Chat Archiv

Foundry-VTT-Modul (`auto-archive`). Verschiebt ältere Spieltage aus dem Chat in Monatsarchive und zeigt sie in einem durchsuchbaren Betrachter.

- **Foundry:** Version 13 (getestet mit 14)
- **Sprache der Oberfläche:** Deutsch

## Funktionen

- **Auto-Archiv:** Beim Start archiviert der aktive GM alles vor den letzten *N* Spieltagen und löscht es danach aus dem Chat. Der heutige Tag bleibt immer im Chat.
- **Monatsarchive:** Die Nachrichten landen in einer JSON-Datei je Monat (Titel `YYYY-MM · Monat Jahr`) unter `worlds/<welt>/chat-archives/`. Bestehende Monatsarchive werden ergänzt, Dubletten über die `_id` ausgeschlossen.
- **Archiv-Betrachter:** Für alle Nutzer. Links die Archivliste (neueste zuerst) mit Suche über Sprecher, Flavor und Inhalt, rechts die Nachrichten, gerendert wie im Chat. Flüsternachrichten an andere bleiben verborgen, Blindwürfe gehen ohne Inhalt in die Suche ein.
- **Schnelle Kompendium-Links:** `@UUID[Compendium…]`-Links entstehen aus dem Index statt aus einem Serverabruf je Dokument. Chat-Log und Seitenleiste warten beim Start nicht mehr darauf.

## Bedienung

Die Chat-Steuerleiste bekommt zwei Knöpfe:

| Knopf | Wirkung | Für wen |
| --- | --- | --- |
| Buch (`fa-book-open`) | Archiv lesen und durchsuchen (ersetzt „Export“) | alle |
| Archivbox (`fa-box-archive`) | Ältere Spieltage sofort archivieren (ersetzt „Chat leeren“) | nur GM |

## Einstellungen

Beide gelten pro Welt.

| Einstellung | Standard | Bedeutung |
| --- | --- | --- |
| Spieltage (Wochentage) | `Di` | Kommagetrennt (`So, Mo, Di, Mi, Do, Fr, Sa`). Nur diese Tage zählen als Spieltag. Nachrichten an anderen Tagen gehören zum vorangehenden Spieltag. Leer = jeder Tag mit Nachrichten. |
| Spieltage im Chat behalten | `1` | Anzahl der letzten Spieltage, die im Chat bleiben (0–30). `0` schaltet das Auto-Archiv aus. |

## Sicherheit beim Archivieren

1. Zuerst wird jedes Monatsarchiv als **neue** Datei geschrieben und durch Neu-Laden gegengeprüft. Die Vorversion bleibt als Datei liegen.
2. Danach wird die Archivliste umgestellt.
3. Erst dann werden die Nachrichten aus dem Chat gelöscht.

Scheitert ein Schritt, bleibt der Chat unverändert.

## Freigabe-Hook für andere Module

Andere Module können das Archivieren zurückhalten. Dazu legen sie im Hook `auto-archive.gate` einen Promise ab, der den Zeitstempel liefert, bis zu dem archiviert werden darf:

```js
Hooks.on("auto-archive.gate", gates => {
	gates.push(meinModul.freigabeBis());
});
```

Der kleinste Zeitstempel gilt. Ohne Eintrag ist alles Ältere frei. Ein Hook ersetzt einen Import, damit kein Modul vom anderen abhängt. Chernobyl D.I.C.E nutzt ihn für den Stand seiner Produktionstafel.

## Übernahme von Altbeständen

Beim ersten Start übernimmt der aktive GM einmalig:

1. Einstellungen und Archivliste der früheren ID `foundry-auto-archive`.
2. Archivliste und Einstellungen aus `chernobyl-dice` (bis Version 1.2 lebte das Archiv dort).
3. Die Archivliste von *Vaux's Archives* (das Modul muss dafür nicht aktiv sein).

Die alten Werte und Dateien bleiben unverändert liegen.

## Installation

Manifest-URL in Foundry unter *Module installieren* eintragen:

```
https://github.com/Anonymus484/auto-archive/releases/latest/download/module.json
```

## Dateien

| Datei | Aufgabe |
| --- | --- |
| `scripts/main.js` | Einstieg, Chat-Knöpfe, Startablauf |
| `scripts/archive.js` | Archivieren, Übernahmen, Freigabe-Hook |
| `scripts/archive-viewer.js` | Betrachter mit Suche |
| `scripts/content-links.js` | Kompendium-Links aus dem Index |
| `scripts/settings.js`, `config.js` | Einstellungen, Konstanten |
| `scripts/old-id.js`, `primary.js` | ID-Übernahme, Wahl des schreibenden Tabs |

## Mitwirkende

Mitentwickelt mit [Claude](https://claude.com/claude-code) (Anthropic).
