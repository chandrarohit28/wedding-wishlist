# WishList

A German and English wedding planner with a private local mode and shared workspaces.

## Run

Use Node 24 and npm. Run `npm ci`, then `npm run dev` and open http://127.0.0.1:5173. For the production build run `npm run build` followed by `npm start` and open http://127.0.0.1:4173. Use the exact origin shown on startup. Restart the dev server after server changes.

### Share a wedding

1. Set up a local plan. Choose **Team → Create shared workspace**. Pick a unique username and password. This copies the entire plan and history to the server. Your original browser copy remains separate. Use the cloud icon next to Team to recognize a shared session.
2. As admin, open **Team → Invite someone**. Give the person a display name and choose permissions. Copy the invitation while it is visible. Share it directly with the intended person. Anyone who gets it first can claim the membership. Unclaimed links expire after seven days.
3. The recipient opens the link and creates their own login for this wedding. Each login belongs to one workspace. Returning members can sign in from the welcome screen or from Team on a device with a local plan.
4. In a task, use **Team member** to assign someone, even before they accept. A typed name does not grant access. Under **Team → Permissions**, change access or revoke it. Revoking removes sessions and releases assignments. Invite the person again to issue a fresh link.
5. The admin can enable **Show Activity in navigation** in Settings. This is a per-browser preference. Activity is never returned to other members.

| Permission | Available choices |
| --- | --- |
| Tasks | Hidden, view all, edit all including sections, view assigned, update assigned status and notes |
| Payments | Hidden, view or edit individual costs and totals |
| Total budget | Separate visibility switch. Only the admin can change settings |
| Guests | Hidden, view or edit, including names, meal information and notes |
| Seating | Hidden, view or edit. Requires guest visibility |
| Activity, invitations, backup | Admin only |

New invitations default to viewing assigned tasks only. All members see the couple, date, venue and currency. Keep sensitive information out of fields shared with other people. In particular, hiding the budget does not hide amounts in visible payments or task notes.

### Plan

- Choose **Manage sections** in Tasks to add, rename or remove sections. Move existing tasks to another section before removing one. The editor also moves individual tasks. Task order defaults to creation order. Each section can have a different sort during the current visit.
- The optional starter checklist uses the current language and calculates deadlines once, compressing a year of milestones into a shorter engagement when needed. Changing the wedding date preserves edited deadlines.
- Check **Up next** for open deadlines and export an all-day calendar snapshot. Reimporting an ICS file may create duplicates in some calendars.
- Use one currency per plan. A budget or payment locks the currency. Costs without a quote count only their recorded payments.
- A guest represents a party of up to 60 people. In Seating, add a table or choose guests on an existing table. Search available parties or use **Other tables** to transfer a party. Save to apply moves together. Auto-arrange keeps parties together, excludes declined invitations and adds tables as needed.

## Storage and deployment

The production build includes a Node HTTP server and a static React client. Deploy `build-server/`, `dist/` and `package.json` together. Start with `node build-server/main.js` from their parent directory. Static hosting alone supports local mode only. No Supabase connection is used.

For remote invitations, configure an HTTPS reverse proxy forwarding the whole origin to a single Node process. Pass the original Origin header, disable caching for /api, and set these runtime environment variables on the server.

- `APP_ORIGIN` is the exact public HTTPS origin without a trailing slash. This controls origin checks and secure cookies. Use one dedicated origin.
- `HOST` defaults to 127.0.0.1 and `PORT` to 4173. Bind a wider interface only behind a trusted proxy. Do not expose the dev server.
- `WEDDING_DB` is a path on persistent, private storage outside web and source directories. The default is ~/.wishlist/planner.db. The database contains personal data. Protect the file, WAL, snapshots and backups. Test database recovery before serving customers. The test suite uses an isolated in-memory database.

Shared plans require connectivity, poll every five seconds and check revisions before writing. Simultaneous edits can conflict. Reload and reapply rejected changes. Permissions are checked on each server request. Revocation cannot recall copies already seen or exported. Shared data is held in memory in the browser. Sessions last up to 30 days. Sign out via Team on shared devices. Signing out can reveal a separate local plan in the same browser.

Local plans use localStorage and work offline after the service worker finishes installing. Anyone with the same browser profile and origin shares one local plan. Edit in one tab. Clearing site data or losing the device can lose the plan. Export JSON backups from Settings locally or Team as a shared admin. Restoring is local only. A JSON backup contains the plan, without login credentials or membership grants. Reassign tasks after restoring to a new workspace.

## Verification

- `npm run typecheck` and `npm test` check the frontend, server and planner logic.
- `npm run build` generates both bundles and a versioned offline cache list.
- `npx playwright install chromium` then `npm run e2e` exercises the build on desktop and phone layouts. To use installed Edge, set `PW_CHANNEL=msedge`.
- `python -m pip install -r tests/requirements-dev.txt` then `python -m pytest tests` checks repository health.

## Release boundaries

This is a self-hosted beta. Registration is open to people who can reach the server. Before public launch, add enrollment controls, password recovery, account deletion, operational monitoring, backup and retention policies, and production abuse protection. The in-process login limit is shared by clients behind one proxy. Test on physical iOS and Android devices. There is no billing integration.

Keep the repository and history private. Earlier revisions and the original source list contain personal planning information. Never serve a repository checkout as a static directory.
