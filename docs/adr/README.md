# Architecture decision records

Non-obvious decisions about this codebase live here, not in code comments ([ADR 1](0001-decisions-live-in-adrs-not-comments.md)). Records are grouped by topic. When a decision belongs to an existing topic, extend that record. Otherwise add `NNNN-short-title.md` with Status / Date / Context / Decision / Consequences.

| # | Topic |
| --- | --- |
| [1](0001-decisions-live-in-adrs-not-comments.md) | Decisions live in ADRs, not code comments (lint ratchet) |
| [2](0002-single-file-offline-build.md) | One offline HTML file |
| [3](0003-desktop-shell.md) | Tauri desktop shell, saving, self-update, release staging |
| [4](0004-en16931-computation-and-xml.md) | EN 16931 totals, tax categories, countries, PDF/A |
| [5](0005-form-input-behaviour.md) | Dates, money input, item rows, defaults |
| [6](0006-persistence-and-migrations.md) | Storage keys, presets, backups, migrations |
| [7](0007-invoice-numbering.md) | Invoice number pattern and counter |
| [8](0008-history-and-statistics.md) | History snapshots, statistics, YoY |
| [9](0009-pdf-layouts.md) | PDF layouts, justification, pagination |
| [10](0010-validation.md) | Inline validation and export pre-flight |
| [11](0011-accessibility.md) | Accessibility |
| [12](0012-motion-and-materials.md) | Springs, motion, materials |
| [13](0013-live-preview-and-resizer.md) | Live preview and the desktop divider |
| [14](0014-ui-shell-and-theme.md) | Shell layout, theme tokens, type |
| [15](0015-invoice-object.md) | The pipeline reads an invoice object, not the DOM |
| [16](0016-modules-and-startup.md) | Topic modules and a fixed start-up order |
| [17](0017-estimates.md) | Estimates: data model, status, numbering, PDF, conversion |
| [18](0018-home-and-navigation.md) | Home view, views, wayfinding, shortcuts |
| [19](0019-receivables.md) | Open and overdue invoices, payment status, history limit |
