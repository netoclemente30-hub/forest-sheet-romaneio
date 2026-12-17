<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- Data is read client-side with react-query (`src/lib/data.ts`) after sign-in in `AppShell`; reads are scoped to the user's company (empresa_id). Why: field team app, SSR has no session.
- Sawn timber uses company-scoped atomic RPCs, database-calculated totals and immutable dispatched packages; new packages queue with stable IDs/audit and project into stock offline, while dispatch requires sync/connectivity. Sawing selection suggests identity without copying log dimensions. Why: prevent duplicate replay/dispatch and preserve measured board quantities.
- Report dialogs deliver blobs on a fresh click via `src/lib/arquivo.ts` (`salvarArquivo`, `compartilharNoWhatsapp`); WhatsApp text from `resumoWhatsappToras` follows the active measure. Why: keep mobile share activation.
- Tora volume uses `volumeTora` in `src/lib/volume.ts` (Smalian, same as the original spreadsheet); measured edits and new queue intent derive volume from all five dimensions. Output guards reject legacy mismatches rather than silently rewriting history; database triggers enforce the equivalent rounded Smalian on new measured writes. Why: labels, manifests and fiscal imports must not use stale manual volumes.
- AUTEX registry and Base management keep field sheets, offline GPS tracks and felling history linked through closure with stable IDs; QR payloads are versioned and resolve current stock before loading. Why: preserve field identity offline and after archival.
- Inventory import uses shared header/number normalization and a lazy browser PDF.js positional adapter, with a preview before company-scoped writes; legacy BASE positions and optional calculations remain supported. Trees are unique by (numero, autex). Why: PDF page continuations and varied Excel layouts must share validation without changing stock conflict behavior.
- Import previews use user/company-scoped draft deletion and clear only after durable local deletion or confirmed import. Why: discarded sheets must not return on reopening or alter inventory.
- Inventory remains in one company-scoped toras table with explicit origem; Base-backed measurements use manejo, reconciliation/fitting/bulk saldo use serraria. Sawmill lists include serraria-origin rows plus received romaneio rows until serrada; manejo lists filter origin. Why: separate workflows without copying logs or breaking QR identity.
- RelatorioToras centralizes exporters and AUTEX/species summaries; PDF measures and totals follow the active mode in manejo/sawmill, preserving Excel/SINAFLOR. Why: PDFs must match the selected view.
- Multi-tenant by company: every data table has empresa_id (DEFAULT minha_empresa(), trigger-filled); RLS scopes all reads/writes to the user's company; user→company link lives in empresa_usuarios; admins create companies and one shared access per company in /usuarios.
- Offline/PWA: vite-plugin-pwa (generateSW, /sw.js) registered only via src/lib/pwa-register.ts, which refuses dev/preview/iframes; offline writes go to an IndexedDB queue (src/lib/offline/fila.ts, injectable store for tests) and sync.ts replays them in order on reconnect, marking conflicts as errors without dropping data; read queries use comCache (src/lib/offline/cache.ts). Why: field work without signal; SW in preview serves stale chunks.
- Activity log: every mutation captures capturarLog (src/lib/registro.ts: email + GPS + timestamp) and writes to public.registros — online directly, offline attached to the queued op so the original time/place is kept. Why: audit who inserted what, where.
- Installation UI captures beforeinstallprompt in useInstallApp at AppShell mount, invokes it only on a user click, and offers browser-specific fallback instructions without registering another worker. Why: installation availability varies by browser and lifecycle.

- Stock reconciliation indexes tree/section/authorization; measurement uses mesmaArvoreSecao (blank matches null, not a wildcard). Selection spans filtered pages. Why: accept unsectioned stock without freezes.
- Log creation and editing share normalized company/tree/section/AUTEX duplicate matching; creation checks queued inserts and current online inventory with the resolved saldo AUTEX. Why: saldo autofill and offline queues must not bypass duplicate warnings.
- Label ordering is centralized in the PDF module and reused by the preview; use creation timestamps with label-number tie-breaking. Why: all print paths must match the launch sequence regardless of selection order.
- Log fitting compares saldo volumes using shared Smalian and scientific-name filtering; identity assignment requires explicit candidate selection and confirmation, preserving measured dimensions and auditing the choice. Allocate the smallest positive unused company label across inventory and queued inserts/renumbers; queued measurements are printable. Why: similar volumes do not prove identity and unsynchronized labels must stay reserved.
- Fitting excludes company-scoped queued insert identities, including errors. Auth defers queries outside login callbacks, loads company independently of roles, caches validated permissions per user/company and retains them only on transport failures, replacing snapshots on authoritative reconnect and clearing them on sign-out; stale responses are ignored. Why: prevent reused measurements and blocked field launches.
- Fitted-log comparisons use company-scoped audit snapshots and offline inserts, excluding reversals. Why: retain original saldo/measurements, not later imports or reused labels.
- Inventory mutations use registrar_operacao (stable offline IDs, atomic snapshot logs); triggers capture other stock writes. Reversal is an admin/company-checked RPC comparing current snapshots and appending a compensating event; legacy logs are non-reversible. Why: undo must never invent old data or overwrite newer work.
- AppShell groups routes into nav sections with sub-tabs. Why: keep URLs/QR links.
- Fiscal emitter registrations persist in company-scoped empresa_emitente under pode_fiscal RLS; manual invoices use unique origins and the existing draft editor/catalog without changing inventory. Why: reuse the emitter across devices while keeping invoice items and stock independent.
- Roles (pode_funcao) are enforced by DB policies/RPCs on every write and replay; client role only shapes navigation. Why: offline roles must not bypass checks.
- Imported sawn-timber manifests are editable company-scoped documents, not stock dispatches; save via an audited, optimistic-concurrency RPC with stable operation IDs. Why: arbitrary imported lengths and corrections must not mutate immutable dispatched packages or duplicate inventory.
- Sawn-timber imported manifests may carry optional historical text references to already-sawn logs in cab.toras_serradas [{autex,numero}], normalized and deduplicated; they never touch stock, packages or sawing state. Why: documents cite sawn logs without a second stock write.
- Cargo QR scanning uses QrLeitorCarga for the full-screen dialog and acceptance feedback; QrScanner owns camera/torch cleanup, and callers retain company/duplicate validation. Why: rejected reads must never confirm a load or leave a camera running.
- Engineer census keeps field observations (optional list + legacy cipó/oco flags, merged by `observacoesDe`) separate from the forest classification (`destinacao`); new census fields stay optional. Why: saved IndexedDB drafts must remain valid and classification rules must not depend on observations.
- Engineer imports map tolerant headers to canonical fields, resolve species by code then unambiguous name, and parse DD/DMS via `parseCoordenada`; exports (CSV/KML/KMZ/GeoJSON) are built locally from `avaliarCenso`. Why: one validation path for every spreadsheet layout, fully offline.
- Sawn-package origin logs are picked through `src/lib/toras-origem-pacote.ts` (company sawn logs, oldest first, suggestions never auto-applied) and stored only as `toras_origem` ids; log volume is reference-only. Why: many-to-many links must not duplicate volume or touch stock.
- Package label QR is released only by `validarQrPacote` (`src/lib/etiqueta-pacote-validada.ts`): synced package, online idempotent publication, then an unauthenticated read of the public sheet; `qrPacote` throws without a public token (no local-id fallback) and offline reprint uses only the stored validated copy, scoped by company. Label page size equals the label in mm; SQL not authorized for the shared database lives in `drizzle/pendentes/`, never in `drizzle/migrations`. Why: a printed QR must always open the public sheet, and unapplied SQL must not enter the migration journal.

- Virtual-log Sinaflor confirmation goes through `sincronizar_toras_virtuais` with `_log.confirmacao_sinaflor {reverter, em}` and full snapshots in `_toras` (`_remover` empty): it only patches `dados.lancadaEm/lancadaPor` on existing rows (author = auth.uid(), never resurrects, revert date mismatch raises SQLSTATE `SF409`); only column `dados` is updatable. Why: stale offline copies and replays must not erase or forge a confirmation.

- Provisions calculations live in `src/lib/provisoes.ts`, use integer cents and civil UTC dates, and never extrapolate the known INSS table. Why: one tested path must power balances and detailed receipts.
- Provisions are company-scoped immutable payments recorded through the security-invoker `registrar_provisao_pagamento` RPC with stable operation keys and transactional audit; only confirmed rows abate balances. Why: prevent cross-company writes, uncertain-response duplicates and unaudited payments.

- The iPhone/Android app lives in `expo/` (Expo Router + NativeWind) and shares the web app's Lovable Cloud accounts and company data; phone code reads/writes only through typed operations under `src/routes/api/public/` (never direct table access), and shared rules such as Smalian volume are mirrored in `expo/lib` with tests. Why: installed builds outlive schema changes and company isolation must stay enforced by the server.
