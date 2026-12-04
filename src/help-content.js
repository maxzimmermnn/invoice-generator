export const HELP_TOPICS = {
  en: [
    { id: 'start', title: 'Getting started', md: `Set up your seller profile once — it appears on every invoice you create. It lives behind the identity chip in the top right corner, next to the ⋯ menu.

Pick a buyer (or add a new one), add line items, and hit Create PDF. The XML is embedded automatically for ZUGFeRD 2.3 / Factur-X (EN 16931 Comfort) compliance.

Everything runs offline in your browser. All data stays in \`localStorage\`; nothing is uploaded anywhere.` },
    { id: 'profiles', title: 'Seller & buyer profiles', md: `Your seller profile is a single business identity — edit it any time from the chip in the top right corner. Master data (address, VAT ID, IBAN, BIC, bank, optional SIRET) is stored locally.

Buyers are saved as reusable profiles. Save, update, or delete them from the Buyer tab; recent customers appear as one-click chips. An optional second name line prints below the buyer name (BT-45), and the buyer reference / Leitweg-ID (BT-10) is required for German government clients. Optional buyer email and phone are saved with the customer, print in the buyer address block of the Modern and Typewriter layouts, and travel in the XML as the buyer contact group (BT-58 / BT-57). DIN 5008 leaves them off the page, because its recipient block is the envelope address field.

When you pick a buyer the tool shows the date and amount of the most recent invoice you sent them.` },
    { id: 'numbering', title: 'Invoice numbering', md: `Numbers follow a pattern with tokens, set during first-run setup. Default: \`{yyyy}-{counter:5}\` e.g. \`2026-00042\`. An internal counter increments after each invoice.

- Available tokens: \`{yyyy}\`, \`{yy}\`, \`{mm}\`, \`{dd}\`, \`{counter}\`, \`{counter:N}\`.
- Change the pattern any time from Invoice info → Numbering & dates → edit pattern.
- The ↻ chip always previews the next number before you apply it.` },
    { id: 'tax', title: 'Tax modes', md: `Choose Standard (S), Reverse charge (AE), Zero-rated (Z), Exempt (E), or Out of scope (O) in Invoice info → Currency & tax.

Non-standard modes replace the per-line VAT calculation with a contextual note printed on the invoice and encoded in the XML (EN 16931 BT-95/BT-96). For reverse charge, the legal note per Art. 196 of Council Directive 2006/112/EC is inserted automatically into both PDF and XML.` },
    { id: 'compliance', title: 'PDF/A-3 & Factur-X', md: `Every generated PDF embeds a machine-readable Factur-X XML attachment (\`factur-x.xml\`) and conforms to PDF/A-3 for long-term archiving. Profile: EN 16931 (Comfort), \`urn:cen.eu:en16931:2017\`.

Use Validate XML before sending to check required fields, IBAN checksum, and VAT-ID plausibility — validation never blocks export. Every problem that names a field is clickable and takes you straight to it. Create PDF runs the same checklist first: if something mandatory is missing it lists every problem at once rather than stopping at the first, and puts the cursor in the first offending field.

Already have a designed PDF (e.g. from InDesign)? Embed XML… retrofits it with the invoice XML. Generated files pass Quba Viewer, Mustang, ELSTER, and strict verapdf validation.` },
    { id: 'filenames', title: 'Filename patterns', md: `Build your own filename using tokens in Invoice info → Filename pattern. The pattern is a real text field — type freely, or click a token chip to append one.

- Tokens: \`{nr}\`, \`{buyer}\`, \`{project}\`, \`{date}\`, \`{category}\`, \`{seller}\`, \`{layout}\`.
- A live preview below shows the resolved filename with its \`.pdf\` suffix.
- The pattern is saved automatically as you type.` },
    { id: 'history', title: 'History & statistics', md: `Every generated invoice is saved automatically (up to 1000 entries, oldest dropped first) — toggleable via the Auto-save switch in the History modal. Open the History from the start page with "Show all" under Invoices, and the statistics with "Details" in "At a glance".

- **Reload** a past invoice back into the form. All fields including buyer, items, tax mode, language, font and layout are restored; the number is auto-assigned.
- **Add past invoice** backfills records that predate this tool so statistics cover full periods.
- Statistics summarizes revenue, invoice counts, averages, a monthly chart and top buyers (click one to drill down), per currency. The Quarters tab shows Q1–Q4 with a year selector, and YoY comparison can be backfilled manually.
- Export CSV dumps the current view as UTF-8 with semicolon separators and decimal commas, so German and French Excel read the amounts as numbers. Column headers follow the interface language.` },
    { id: 'estimates', title: 'Estimates', md: `An estimate (a quote) is the second document type next to the invoice. Start one with the "New estimate" tile on Home, or press E.

- **Autosave.** An estimate saves itself as you type. A new one appears in the list only after your first edit, and that is when its number is used up; one you leave untouched leaves nothing behind.
- **Numbering.** Estimates have their own series, by default \`KV-{yyyy}-{counter:3}\`, independent of your invoice numbers. Change the pattern in Settings (⋯ menu).
- **Items and options.** Buyer, items, currency, tax mode and layout work as on invoices. Tick "Optional" on a line to offer it as an option: options print in a block of their own and are never part of the total.
- **Validity, payment terms, deposit.** Set how long the estimate is valid and the payment terms the invoice will use later. A deposit on acceptance is a percentage of the total or a fixed amount and prints below the total.
- **Texts.** Intro and closing text have their own defaults and presets per language. Usage rights are free text per estimate and carry over to the invoice.
- **Terms and conditions.** Keep your T&C per language in Settings or directly in the estimate. Each estimate keeps its own copy; when your terms change later, the editor offers "Use current terms". They print on pages of their own. An acceptance block with place, date and signature lines can be added.
- **Status.** Draft → Sent (automatically once the PDF is saved) → Accepted or Declined (set by hand in the editor or in the ⋯ menu on Home). A draft or sent estimate past its validity date shows as Expired. When an invoice made from it is exported, it becomes Invoiced.
- **Create invoice.** From the editor or from Home. If the estimate has options, pick the items that go into the invoice. The invoice gets the next invoice number, the buyer, the items, the payment terms and the usage rights, and prints "Reference: estimate KV-… of …". In the XML the estimate number travels as the seller's order reference (BT-14). You can remove the reference in Invoice info.
- **Home.** Home lists your estimates (Open / Accepted / All) with Open, Create invoice and a ⋯ menu to set the status, duplicate, export the PDF or delete, with Undo. Estimates never count as revenue: Home shows the net sum of open estimates and the acceptance rate separately.` },
    { id: 'receivables', title: 'Open invoices', md: `Home shows which exported invoices are still unpaid. There is no bank connection: you mark payments yourself.

- **Status.** Every exported invoice starts as open. It is overdue from the day after its due date ("due today" still counts as open). Mark it **Paid** with the date the money arrived (not before the invoice date, not in the future), or **void** it from the ⋯ menu; the same menu reopens a paid or voided invoice. Every change shows **Undo** in the message, also with ⌘/Ctrl+Z.
- **Summary.** Per currency, without conversion: the open sum and count, how much of it is overdue and the oldest overdue invoice, split into 1–30, 31–60 and over 60 days overdue.
- **List.** Open, Overdue and Paid, oldest due date first (paid: latest payment first); the start page shows the first eight, and "Show all" opens the History with the same payment filter, where paid and voided invoices can also be reopened. **Open** loads the invoice into the editor unchanged, with its number, date and due date; exporting it again is a correction and keeps its payment status.
- **Older invoices.** Invoices exported before this feature have no payment status and don't count yet. Home offers to mark everything before a date as paid (the rest becomes open), to go through them one by one, or to decide later.
- **Due date.** Invoices without a stored due date use the invoice date plus your default payment term and say "due date estimated".
- **Elsewhere.** The History shows a payment badge on every exported invoice and filters by it, the buyer tab tells you how many invoices of that buyer are open or overdue, and "At a glance" shows the overdue sum. The history limit never drops an open invoice. Hand-entered past invoices never count. With the history switched off, new invoices don't appear here.
- **Privacy mode.** The eye button in the header blurs amounts, for working where others can see your screen: the start page, History, Statistics, the previous-year entry, the dialogs that list invoices or items, the totals in the editor and the live preview. Price and amount fields become readable while you type in them. It stays on until you switch it off.` },
    { id: 'shortcuts', title: 'Keyboard shortcuts', md: `The ⌘/Ctrl combinations work even while you type in a field, but not while a dialog is open. Esc always works. The single keys 0, E, 1 / 2 / 3 and ? work only outside text fields and dialogs.

- 0 — Go to Home
- E — New estimate
- ⌘/Ctrl + Enter — In an invoice: Create PDF. In an estimate: Estimate as PDF. Nothing on Home.
- ⌘ + D on a Mac, Ctrl + D elsewhere — Duplicate the last exported invoice and open it in the invoice editor (also in the invoice editor's ⋯ menu, next to "New invoice"). If the invoice holds unsaved work, the ⋯ menu opens and asks first.
- ⌘/Ctrl + Z — While a notification offers Undo (after deleting an estimate, or changing an invoice's payment status): undo. Inside a text field it undoes your typing as usual.
- 1 / 2 / 3 — In the editor: jump to Buyer / Items / Invoice info (Estimate info in an estimate)
- ? — Open this Help panel
- Esc — Close the topmost dialog, menu or panel, or cancel a pending confirmation. Esc never leaves the editor: use 0 or "Home" in the title for that.
- ↑ / ↓ in the ⋯ menu of an estimate or an open invoice on Home — Move between its entries; Tab or Esc closes it
- Tab — Inside a modal, cycles within it; the form behind stays out of reach until it closes
- ← / → or ↑ / ↓ on the tabs — Move between Buyer, Items and Invoice info; Home / End jump to the first / last tab

These keys work *inside* a line item, where the ones above stay out of the way:

- ↑ / ↓ in a quantity field — step by whole units (\`2.5\` up becomes \`3\`). The same two arrows appear at the right edge of the field while it has focus.
- Enter in the description, unit price or VAT field — insert a row below and jump to its description` },
  ],
  de: [
    { id: 'start', title: 'Erste Schritte', md: `Lege dein Verkäuferprofil einmal an — es erscheint auf jeder Rechnung, die du erstellst. Du findest es hinter dem Identitäts-Chip oben rechts, neben dem ⋯-Menü.

Wähle einen Kunden (oder lege einen neuen an), erfasse die Positionen und klicke auf „PDF erstellen“. Das XML wird automatisch eingebettet, konform zu ZUGFeRD 2.3 / Factur-X (EN 16931 Comfort).

Alles läuft offline in deinem Browser. Sämtliche Daten bleiben im \`localStorage\`; nichts wird irgendwohin hochgeladen.` },
    { id: 'profiles', title: 'Verkäufer- & Kundenprofile', md: `Dein Verkäuferprofil ist eine einzelne Geschäftsidentität — bearbeite es jederzeit über den Chip oben rechts. Die Stammdaten (Anschrift, USt-IdNr., IBAN, BIC, Bank, optionale SIRET) liegen lokal.

Kunden werden als wiederverwendbare Profile gespeichert. Anlegen, aktualisieren und löschen kannst du sie im Tab „Käufer“; zuletzt genutzte Kunden erscheinen als Chips für einen Klick. Eine optionale zweite Namenszeile wird unter dem Käufernamen gedruckt (BT-45), und die Käuferreferenz bzw. Leitweg-ID (BT-10) ist für deutsche öffentliche Auftraggeber Pflicht. Optionale E-Mail und Telefonnummer des Käufers werden mit dem Kunden gespeichert, im Adressblock der Layouts „Modern“ und „Typewriter“ gedruckt und als Käufer-Kontaktgruppe ins XML übernommen (BT-58 / BT-57). DIN 5008 lässt sie auf dem Papier weg, weil dessen Empfängerblock das Anschriftenfeld für das Fensterkuvert ist.

Wenn du einen Kunden auswählst, zeigt das Tool Datum und Betrag der letzten Rechnung, die du ihm gestellt hast.` },
    { id: 'numbering', title: 'Rechnungsnummern', md: `Nummern folgen einem Muster aus Platzhaltern, das bei der Ersteinrichtung festgelegt wird. Standard: \`{yyyy}-{counter:5}\`, also z. B. \`2026-00042\`. Ein interner Zähler wird nach jeder Rechnung erhöht.

- Verfügbare Platzhalter: \`{yyyy}\`, \`{yy}\`, \`{mm}\`, \`{dd}\`, \`{counter}\`, \`{counter:N}\`.
- Das Muster lässt sich jederzeit ändern: Rechnungsdaten → Nummerierung & Daten → Muster bearbeiten.
- Der ↻-Chip zeigt immer die nächste Nummer, bevor du sie übernimmst.` },
    { id: 'tax', title: 'Steuerfälle', md: `Wähle Regelbesteuerung (S), Reverse Charge (AE), Nullsatz (Z), Steuerbefreit (E) oder Nicht steuerbar (O) unter Rechnungsdaten → Währung & Steuer.

Alle Fälle außer der Regelbesteuerung ersetzen die zeilenweise MwSt-Berechnung durch einen passenden Hinweis, der auf der Rechnung gedruckt und im XML kodiert wird (EN 16931 BT-95/BT-96). Beim Reverse Charge wird der rechtliche Hinweis nach Art. 196 der Richtlinie 2006/112/EG automatisch in PDF und XML eingefügt.` },
    { id: 'compliance', title: 'PDF/A-3 & Factur-X', md: `Jedes erzeugte PDF enthält einen maschinenlesbaren Factur-X-XML-Anhang (\`factur-x.xml\`) und entspricht PDF/A-3 für die Langzeitarchivierung. Profil: EN 16931 (Comfort), \`urn:cen.eu:en16931:2017\`.

Nutze „XML prüfen“ vor dem Versand, um Pflichtfelder, IBAN-Prüfsumme und Plausibilität der USt-IdNr. zu kontrollieren — die Prüfung blockiert den Export nie. Jeder Punkt, der ein Feld benennt, ist anklickbar und bringt dich direkt dorthin. „PDF erstellen“ führt dieselbe Prüfung vorab aus: Fehlt etwas Pflichtiges, werden alle Punkte auf einmal aufgelistet statt nur der erste, und der Cursor landet im ersten betroffenen Feld.

Du hast bereits ein gestaltetes PDF, etwa aus InDesign? „XML einbetten…“ rüstet es mit dem Rechnungs-XML nach. Die erzeugten Dateien bestehen Quba Viewer, Mustang, ELSTER und die strenge verapdf-Prüfung.` },
    { id: 'filenames', title: 'Dateinamen-Muster', md: `Baue deinen eigenen Dateinamen aus Platzhaltern unter Rechnungsdaten → Dateiname. Das Muster ist ein echtes Textfeld — tippe frei, oder klicke einen Platzhalter-Chip an, um ihn anzuhängen.

- Platzhalter: \`{nr}\`, \`{buyer}\`, \`{project}\`, \`{date}\`, \`{category}\`, \`{seller}\`, \`{layout}\`.
- Eine Live-Vorschau darunter zeigt den aufgelösten Dateinamen samt \`.pdf\`-Endung.
- Das Muster wird beim Tippen automatisch gespeichert.` },
    { id: 'history', title: 'Verlauf & Statistik', md: `Jede erzeugte Rechnung wird automatisch gespeichert (bis zu 1000 Einträge, die ältesten fallen zuerst heraus) — abschaltbar über den Schalter „Automatisch speichern“ im Verlaufs-Dialog. Den Verlauf öffnest du auf der Startseite mit „Alle anzeigen“ unter Rechnungen, die Statistik mit „Details“ im „Überblick“.

- **Neu laden** holt eine frühere Rechnung zurück ins Formular. Alle Felder werden wiederhergestellt, inklusive Käufer, Positionen, Steuerfall, Sprache, Schrift und Layout; die Nummer wird neu vergeben.
- **Frühere Rechnung erfassen** trägt Vorgänge nach, die älter sind als dieses Tool, damit die Statistik ganze Zeiträume abdeckt.
- Die Statistik fasst Umsatz, Rechnungsanzahl, Durchschnitte, ein Monatsdiagramm und die wichtigsten Kunden zusammen (anklicken für Details), getrennt nach Währung. Der Tab „Quartale“ zeigt Q1–Q4 mit Jahresauswahl, und der Jahresvergleich lässt sich manuell nachtragen.
- „CSV exportieren“ gibt die aktuelle Ansicht als UTF-8 mit Semikolon als Trennzeichen und Dezimalkomma aus, sodass deutsches und französisches Excel die Beträge als Zahlen liest. Die Spaltenköpfe folgen der Oberflächensprache.` },
    { id: 'estimates', title: 'Kostenvoranschläge', md: `Ein Kostenvoranschlag ist neben der Rechnung die zweite Dokumentart. Du beginnst einen über die Kachel „Neuer Kostenvoranschlag“ auf der Startseite oder mit der Taste E.

- **Automatisch gespeichert.** Ein Kostenvoranschlag speichert sich, während du tippst. Ein neuer erscheint erst nach der ersten Eingabe in der Liste, und erst dann ist seine Nummer vergeben; lässt du ihn unberührt, bleibt nichts zurück.
- **Nummern.** Kostenvoranschläge haben einen eigenen Nummernkreis, standardmäßig \`KV-{yyyy}-{counter:3}\`, unabhängig von den Rechnungsnummern. Das Muster änderst du in den Einstellungen (⋯-Menü).
- **Positionen und Optionen.** Käufer, Positionen, Währung, Steuerfall und Layout funktionieren wie bei Rechnungen. Markiere eine Zeile als „Optional“, um sie als Option anzubieten: Optionen stehen in einem eigenen Block und zählen nie zur Summe.
- **Gültigkeit, Zahlungsziel, Anzahlung.** Lege fest, wie lange der Kostenvoranschlag gilt und welches Zahlungsziel die spätere Rechnung bekommt. Eine Anzahlung bei Annahme ist ein Prozentsatz der Summe oder ein fester Betrag und steht unter der Summe.
- **Texte.** Einleitung und Schlusstext haben eigene Standardtexte und Vorlagen je Sprache. Nutzungsrechte sind freier Text je Kostenvoranschlag und wandern mit in die Rechnung.
- **AGB.** Deine AGB pflegst du je Sprache in den Einstellungen oder direkt im Kostenvoranschlag. Jeder Kostenvoranschlag behält seine eigene Fassung; ändern sich deine AGB später, bietet der Editor „Aktuelle übernehmen“ an. Sie werden auf eigenen Seiten gedruckt. Ein Annahmeblock mit Ort, Datum und Unterschriftslinien lässt sich dazunehmen.
- **Status.** Entwurf → Versendet (automatisch, sobald das PDF gespeichert ist) → Angenommen oder Abgelehnt (von Hand im Editor oder im ⋯-Menü auf der Startseite). Ein Entwurf oder versendeter Kostenvoranschlag nach Ablauf der Gültigkeit erscheint als Abgelaufen. Wird eine daraus erstellte Rechnung exportiert, ist er Abgerechnet.
- **Rechnung erstellen.** Im Editor oder auf der Startseite. Hat der Kostenvoranschlag Optionen, wählst du die Positionen für die Rechnung aus. Die Rechnung bekommt die nächste Rechnungsnummer, Käufer, Positionen, Zahlungsziel und Nutzungsrechte und druckt „Bezug: Kostenvoranschlag KV-… vom …“. Im XML steht die Nummer des Kostenvoranschlags als Auftragsreferenz des Verkäufers (BT-14). Unter Rechnungsdaten lässt sich der Bezug entfernen.
- **Startseite.** Die Startseite listet deine Kostenvoranschläge (Offen / Angenommen / Alle) mit Öffnen, Rechnung erstellen und einem ⋯-Menü zum Setzen des Status, Duplizieren, PDF-Export und Löschen, mit Rückgängig. Kostenvoranschläge zählen nie als Umsatz: Die Startseite zeigt die Nettosumme offener Kostenvoranschläge und die Annahmequote getrennt.` },
    { id: 'receivables', title: 'Offene Rechnungen', md: `Die Startseite zeigt, welche exportierten Rechnungen noch nicht bezahlt sind. Es gibt keine Bankanbindung: Zahlungen trägst du selbst ein.

- **Status.** Jede exportierte Rechnung ist zunächst offen. Ab dem Tag nach ihrer Fälligkeit ist sie überfällig („heute fällig“ zählt noch als offen). Mit **Bezahlt** trägst du das Datum des Zahlungseingangs ein (nicht vor dem Rechnungsdatum, nicht in der Zukunft), über das ⋯-Menü markierst du sie als **storniert**; dasselbe Menü macht eine bezahlte oder stornierte Rechnung wieder offen. Jede Änderung bietet in der Meldung **Rückgängig** an, auch mit ⌘/Strg+Z.
- **Übersicht.** Je Währung, ohne Umrechnung: offene Summe und Anzahl, wie viel davon überfällig ist und seit wann die älteste, aufgeteilt in 1–30, 31–60 und über 60 Tage überfällig.
- **Liste.** Offen, Überfällig und Bezahlt, älteste Fälligkeit zuerst (bezahlt: jüngster Zahlungseingang zuerst). Die Startseite zeigt die ersten acht; „Alle anzeigen“ öffnet den Verlauf mit demselben Zahlstatus-Filter, wo sich bezahlte und stornierte Rechnungen auch wieder öffnen lassen. **Öffnen** lädt die Rechnung unverändert in den Editor, mit Nummer, Datum und Fälligkeit; ein erneuter Export ist eine Korrektur und behält den Zahlstatus.
- **Ältere Rechnungen.** Rechnungen, die vor dieser Funktion exportiert wurden, haben keinen Zahlstatus und zählen noch nicht mit. Die Startseite bietet an, alle vor einem Datum als bezahlt zu markieren (die übrigen werden offen), sie einzeln durchzugehen oder später zu entscheiden.
- **Fälligkeit.** Rechnungen ohne gespeicherte Fälligkeit nehmen das Rechnungsdatum plus dein Standard-Zahlungsziel und zeigen „Fälligkeit geschätzt“.
- **Außerdem.** Der Verlauf zeigt bei jeder exportierten Rechnung den Zahlstatus und filtert danach, der Käufer-Tab sagt dir, wie viele Rechnungen dieses Kunden offen oder überfällig sind, und „Auf einen Blick“ zeigt die überfällige Summe. Das Verlaufslimit löscht nie eine offene Rechnung. Von Hand nachgetragene Rechnungen zählen nie mit. Ist der Verlauf ausgeschaltet, erscheinen neue Rechnungen hier nicht.
- **Privatmodus.** Der Augen-Knopf in der Kopfzeile macht Beträge unscharf, wenn andere auf deinen Bildschirm schauen können: Startseite, Verlauf, Statistik, Vorjahreswerte, die Dialoge mit Rechnungen oder Positionen, die Summen im Editor und die Live-Vorschau. Preis- und Betragsfelder werden lesbar, solange du darin tippst. Er bleibt an, bis du ihn ausschaltest.` },
    { id: 'shortcuts', title: 'Tastenkürzel', md: `Die ⌘/Strg-Kombinationen wirken auch, während du in einem Feld tippst, aber nicht, solange ein Dialog offen ist. Esc wirkt immer. Die Einzeltasten 0, E, 1 / 2 / 3 und ? wirken nur außerhalb von Textfeldern und Dialogen.

- 0 — Zur Startseite
- E — Neuer Kostenvoranschlag
- ⌘/Strg + Enter — Im Editor: PDF erstellen, für die Rechnung wie für den Kostenvoranschlag. Auf der Startseite nichts.
- ⌘ + D auf dem Mac, Strg + D sonst — Letzte exportierte Rechnung duplizieren und im Rechnungseditor öffnen (auch im ⋯-Menü des Rechnungseditors, neben „Neue Rechnung“). Enthält die Rechnung ungesicherte Eingaben, öffnet sich das ⋯-Menü und fragt vorher nach.
- ⌘/Strg + Z — Solange eine Meldung „Rückgängig“ anbietet (nach dem Löschen eines Kostenvoranschlags oder einer Änderung am Zahlstatus): rückgängig machen. In einem Textfeld macht es wie gewohnt das Tippen rückgängig.
- 1 / 2 / 3 — Im Editor: zu Käufer / Positionen / Rechnungsdaten (im Kostenvoranschlag: Angaben) springen
- ? — Diese Hilfe öffnen
- Esc — Obersten Dialog, Menü oder Panel schließen, oder eine offene Rückfrage abbrechen. Esc verlässt den Editor nie: Dafür gibt es 0 oder „Start“ im Titel.
- ↑ / ↓ im ⋯-Menü eines Kostenvoranschlags oder einer offenen Rechnung auf der Startseite — Zwischen den Einträgen wechseln; Tab oder Esc schließt es
- Tab — In einem Dialog bleibt der Fokus darin; das Formular dahinter ist bis zum Schließen nicht erreichbar
- ← / → oder ↑ / ↓ auf den Tabs — Zwischen Käufer, Positionen und Rechnungsdaten wechseln; Pos1 / Ende springen zum ersten / letzten Tab

Diese Tasten wirken *innerhalb* einer Position, wo die obigen sich zurückhalten:

- ↑ / ↓ im Mengenfeld — in ganzen Einheiten schrittweise ändern (aus \`2,5\` wird nach oben \`3\`). Dieselben zwei Pfeile erscheinen am rechten Rand des Feldes, solange es den Fokus hat.
- Enter in Beschreibung, Einzelpreis oder MwSt-Feld — fügt darunter eine Zeile ein und springt in deren Beschreibung` },
  ],
  fr: [
    { id: 'start', title: 'Premiers pas', md: `Renseigne ton profil vendeur une seule fois — il apparaît sur chaque facture que tu crées. Il se trouve derrière la puce d'identité en haut à droite, à côté du menu ⋯.

Choisis un client (ou ajoutes-en un), saisis les lignes, puis clique sur « Créer le PDF ». Le XML est intégré automatiquement, conformément à ZUGFeRD 2.3 / Factur-X (EN 16931 Comfort).

Tout fonctionne hors ligne dans ton navigateur. Toutes les données restent dans le \`localStorage\` ; rien n'est envoyé nulle part.` },
    { id: 'profiles', title: 'Profils vendeur & client', md: `Ton profil vendeur est une identité d'entreprise unique — modifie-le à tout moment depuis la puce en haut à droite. Les données de base (adresse, numéro de TVA, IBAN, BIC, banque, SIRET facultatif) sont stockées localement.

Les clients sont enregistrés comme profils réutilisables. Enregistre-les, mets-les à jour ou supprime-les depuis l'onglet « Client » ; les clients récents apparaissent sous forme de puces accessibles en un clic. Une deuxième ligne de nom facultative s'imprime sous le nom du client (BT-45), et la référence client / Leitweg-ID (BT-10) est obligatoire pour les administrations allemandes. L'e-mail et le téléphone facultatifs du client sont enregistrés avec lui, imprimés dans le bloc d'adresse des mises en page « Modern » et « Typewriter », et transmis dans le XML comme groupe de contact acheteur (BT-58 / BT-57). DIN 5008 les omet volontairement, son bloc destinataire servant de zone d'adresse pour l'enveloppe à fenêtre.

Quand tu choisis un client, l'outil affiche la date et le montant de la dernière facture que tu lui as adressée.` },
    { id: 'numbering', title: 'Numérotation des factures', md: `Les numéros suivent un motif à jetons, défini lors de la configuration initiale. Par défaut : \`{yyyy}-{counter:5}\`, par exemple \`2026-00042\`. Un compteur interne s'incrémente après chaque facture.

- Jetons disponibles : \`{yyyy}\`, \`{yy}\`, \`{mm}\`, \`{dd}\`, \`{counter}\`, \`{counter:N}\`.
- Le motif se modifie à tout moment : Détails de la facture → Numérotation & dates → modifier le motif.
- La puce ↻ prévisualise toujours le prochain numéro avant que tu l'appliques.` },
    { id: 'tax', title: 'Régimes de TVA', md: `Choisis Régime normal (S), Autoliquidation (AE), Taux zéro (Z), Exonéré (E) ou Hors champ (O) dans Détails de la facture → Devise & TVA.

Tous les régimes autres que le régime normal remplacent le calcul de TVA ligne par ligne par une mention adaptée, imprimée sur la facture et encodée dans le XML (EN 16931 BT-95/BT-96). Pour l'autoliquidation, la mention légale au titre de l'art. 196 de la directive 2006/112/CE est insérée automatiquement dans le PDF et dans le XML.` },
    { id: 'compliance', title: 'PDF/A-3 & Factur-X', md: `Chaque PDF généré intègre une pièce jointe XML Factur-X lisible par machine (\`factur-x.xml\`) et respecte PDF/A-3 pour l'archivage à long terme. Profil : EN 16931 (Comfort), \`urn:cen.eu:en16931:2017\`.

Utilise « Valider le XML » avant l'envoi pour contrôler les champs obligatoires, la clé de l'IBAN et la plausibilité du numéro de TVA — la validation ne bloque jamais l'export. Chaque point qui nomme un champ est cliquable et t'y emmène directement. « Créer le PDF » lance la même liste au préalable : s'il manque quelque chose d'obligatoire, tous les points sont listés d'un coup au lieu du premier seulement, et le curseur se place dans le premier champ concerné.

Tu as déjà un PDF mis en page, par exemple depuis InDesign ? « Intégrer le XML… » y ajoute le XML de la facture. Les fichiers produits passent Quba Viewer, Mustang, ELSTER et la validation stricte verapdf.` },
    { id: 'filenames', title: 'Motifs de nom de fichier', md: `Compose ton propre nom de fichier à partir de jetons, dans Détails de la facture → Nom de fichier. Le motif est un vrai champ texte — écris librement, ou clique sur une puce de jeton pour l'ajouter.

- Jetons : \`{nr}\`, \`{buyer}\`, \`{project}\`, \`{date}\`, \`{category}\`, \`{seller}\`, \`{layout}\`.
- Un aperçu en direct, juste en dessous, montre le nom résolu avec son extension \`.pdf\`.
- Le motif est enregistré automatiquement au fil de la frappe.` },
    { id: 'history', title: 'Historique & statistiques', md: `Chaque facture générée est enregistrée automatiquement (jusqu'à 1000 entrées, les plus anciennes disparaissant en premier) — désactivable via l'interrupteur « Enregistrement automatique » dans la fenêtre Historique. Ouvre l'historique depuis l'accueil avec « Tout afficher » sous Factures, et les statistiques avec « Détails » dans « En bref ».

- **Recharger** ramène une facture passée dans le formulaire. Tous les champs sont restaurés, y compris client, lignes, régime de TVA, langue, police et mise en page ; le numéro est réattribué.
- **Ajouter une facture passée** permet de saisir après coup des documents antérieurs à cet outil, pour que les statistiques couvrent des périodes complètes.
- Les statistiques résument le chiffre d'affaires, le nombre de factures, les moyennes, un graphique mensuel et les principaux clients (clique sur l'un d'eux pour le détail), par devise. L'onglet « Trimestres » affiche T1–T4 avec un sélecteur d'année, et la comparaison annuelle peut être complétée manuellement.
- « Exporter en CSV » produit la vue courante en UTF-8 avec point-virgule comme séparateur et virgule décimale, pour qu'Excel en français ou en allemand lise les montants comme des nombres. Les en-têtes de colonnes suivent la langue de l'interface.` },
    { id: 'estimates', title: 'Devis', md: `Le devis est le second type de document, à côté de la facture. Commence-en un avec la tuile « Nouveau devis » sur l'accueil, ou appuie sur E.

- **Enregistrement automatique.** Un devis s'enregistre pendant la saisie. Un nouveau devis n'apparaît dans la liste qu'après ta première saisie, et c'est alors que son numéro est attribué ; si tu n'y touches pas, il ne laisse aucune trace.
- **Numérotation.** Les devis ont leur propre série, par défaut \`KV-{yyyy}-{counter:3}\`, indépendante des numéros de facture. Modifie le motif dans les Réglages (menu ⋯).
- **Lignes et options.** Client, lignes, devise, régime de TVA et mise en page fonctionnent comme pour les factures. Coche « En option » sur une ligne pour la proposer en option : les options sont imprimées dans un bloc à part et ne comptent jamais dans le total.
- **Validité, conditions de paiement, acompte.** Indique la durée de validité du devis et les conditions de paiement de la future facture. Un acompte à l'acceptation est un pourcentage du total ou un montant fixe, imprimé sous le total.
- **Textes.** L'introduction et le texte de conclusion ont leurs propres textes par défaut et modèles par langue. Les droits d'utilisation sont un texte libre par devis et sont repris dans la facture.
- **CGV.** Tes CGV se gèrent par langue dans les Réglages ou directement dans le devis. Chaque devis garde sa propre version ; si tes CGV changent ensuite, l'éditeur propose « Reprendre les actuelles ». Elles sont imprimées sur des pages à part. Un bloc d'acceptation avec lieu, date et lignes de signature (« Bon pour accord ») peut être ajouté.
- **Statut.** Brouillon → Envoyé (automatiquement une fois le PDF enregistré) → Accepté ou Refusé (à la main dans l'éditeur ou dans le menu ⋯ de l'accueil). Un brouillon ou un devis envoyé dont la date de validité est dépassée apparaît comme Expiré. Dès qu'une facture issue de ce devis est exportée, il devient Facturé.
- **Créer la facture.** Depuis l'éditeur ou l'accueil. Si le devis contient des options, choisis les lignes qui passent dans la facture. La facture reçoit le prochain numéro de facture, le client, les lignes, les conditions de paiement et les droits d'utilisation, et imprime « Référence : devis KV-… du … ». Dans le XML, le numéro du devis figure comme référence de commande du vendeur (BT-14). La référence peut être retirée dans Détails de la facture.
- **Accueil.** L'accueil liste tes devis (En cours / Acceptés / Tous) avec Ouvrir, Créer la facture et un menu ⋯ pour changer le statut, dupliquer, exporter le PDF ou supprimer, avec Annuler. Les devis ne comptent jamais comme chiffre d'affaires : l'accueil affiche à part le total HT des devis en cours et le taux d'acceptation.` },
    { id: 'receivables', title: 'Factures en attente', md: `L'accueil montre quelles factures exportées ne sont pas encore payées. Il n'y a pas de connexion bancaire : tu indiques toi-même les paiements.

- **Statut.** Chaque facture exportée est d'abord en attente. Elle est en retard à partir du lendemain de son échéance (« échéance aujourd'hui » compte encore comme en attente). Marque-la **Payée** avec la date de réception du paiement (pas avant la date de facture, pas dans le futur), ou **annulée** depuis le menu ⋯ ; ce même menu remet en attente une facture payée ou annulée. Chaque changement propose **Annuler** dans le message, aussi avec ⌘/Ctrl+Z.
- **Synthèse.** Par devise, sans conversion : la somme et le nombre en attente, la part en retard et l'ancienneté du plus ancien retard, répartie en 1–30, 31–60 et plus de 60 jours de retard.
- **Liste.** En attente, En retard et Payées, échéance la plus ancienne d'abord (payées : paiement le plus récent d'abord) ; l'accueil affiche les huit premières, et « Tout afficher » ouvre l'historique avec le même filtre de paiement, où les factures payées et annulées peuvent aussi être rouvertes. **Ouvrir** charge la facture telle quelle dans l'éditeur, avec son numéro, sa date et son échéance ; l'exporter de nouveau est une correction et conserve son statut de paiement.
- **Factures anciennes.** Les factures exportées avant cette fonction n'ont pas de statut de paiement et ne comptent pas encore. L'accueil propose de marquer comme payées toutes celles d'avant une date (les autres restent en attente), de les passer en revue une à une, ou de décider plus tard.
- **Échéance.** Les factures sans échéance enregistrée prennent la date de facture plus ton délai de paiement par défaut et affichent « échéance estimée ».
- **Ailleurs.** L'historique affiche un badge de paiement sur chaque facture exportée et filtre selon ce statut, l'onglet client indique combien de factures de ce client sont en attente ou en retard, et « En un coup d'œil » affiche la somme en retard. La limite de l'historique ne supprime jamais une facture en attente. Les factures saisies à la main ne comptent jamais. Avec l'historique désactivé, les nouvelles factures n'apparaissent pas ici.
- **Mode discret.** Le bouton œil de l'en-tête floute les montants, quand d'autres peuvent voir ton écran : accueil, historique, statistiques, valeurs de l'année précédente, dialogues listant des factures ou des lignes, totaux de l'éditeur et aperçu en direct. Les champs de prix et de montant redeviennent lisibles pendant la saisie. Il reste actif jusqu'à ce que tu le désactives.` },
    { id: 'shortcuts', title: 'Raccourcis clavier', md: `Les combinaisons ⌘/Ctrl fonctionnent même pendant la saisie dans un champ, mais pas tant qu'une fenêtre modale est ouverte. Échap fonctionne toujours. Les touches seules 0, E, 1 / 2 / 3 et ? ne fonctionnent qu'en dehors des champs de texte et des fenêtres modales.

- 0 — Aller à l'accueil
- E — Nouveau devis
- ⌘/Ctrl + Entrée — Dans une facture : Créer le PDF. Dans un devis : Devis en PDF. Rien sur l'accueil.
- ⌘ + D sur Mac, Ctrl + D ailleurs — Dupliquer la dernière facture exportée et l'ouvrir dans l'éditeur de facture (aussi dans le menu ⋯ de l'éditeur de facture, à côté de « Nouvelle facture »). Si la facture contient une saisie non enregistrée, le menu ⋯ s'ouvre et demande une confirmation.
- ⌘/Ctrl + Z — Tant qu'une notification propose Annuler (après la suppression d'un devis ou un changement de statut de paiement) : annuler. Dans un champ de texte, annule la saisie comme d'habitude.
- 1 / 2 / 3 — Dans l'éditeur : aller à Client / Lignes / Détails de la facture (Infos devis dans un devis)
- ? — Ouvrir cette aide
- Échap — Fermer la fenêtre modale du dessus, le menu ou le panneau, ou annuler une confirmation en attente. Échap ne quitte jamais l'éditeur : utilise 0 ou « Accueil » dans le titre.
- ↑ / ↓ dans le menu ⋯ d'un devis ou d'une facture en attente sur l'accueil — Passer d'une entrée à l'autre ; Tab ou Échap le ferme
- Tab — Dans une fenêtre modale, le focus y reste ; le formulaire derrière est hors d'atteinte jusqu'à sa fermeture
- ← / → ou ↑ / ↓ sur les onglets — Passer de Client à Lignes puis Détails de la facture ; Début / Fin vont au premier / dernier onglet

Ces touches agissent *à l'intérieur* d'une ligne, là où les précédentes s'effacent :

- ↑ / ↓ dans un champ quantité — incrémente par unités entières (\`2,5\` vers le haut devient \`3\`). Les deux mêmes flèches apparaissent au bord droit du champ tant qu'il a le focus.
- Entrée dans la description, le prix unitaire ou la TVA — insère une ligne en dessous et saute dans sa description` },
  ],
};
