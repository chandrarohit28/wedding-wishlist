# WishList

A German and English wedding planner with a private local mode and shared workspaces.

## Try the mobile app

Choose **Explore a sample wedding** to open a fictional wedding. Switch from Alex to Mia, finish an assigned task, then return to Alex and open **All → Activity**. Sam manages guests and seating without seeing the budget. Leaving the demo discards changes.

| Home and team preview | Budget with sub-items |
| --- | --- |
| <img src="docs/screens/dashboard.png" width="300" alt="The sample wedding dashboard with the owner selected"> | <img src="docs/screens/payments.png" width="300" alt="Flowers total of €800, €200 paid and €600 remaining, with three separate items"> |

**Budget.** Add a standalone cost with **+ Item**. To split a cost, enable **Make this a sub-item**, enter **Flowers** as the main item and name the first cost **Car flowers**. Use **+ Sub-item** for table and hall decorations. Each cost can have its own vendor, quote, due date and dated payments. Tap the parent to collapse it. Searching the list keeps the full parent total visible. When converting an existing cost, change its amount to the first part's price to avoid counting the full quote twice.

**Tasks.** Start empty, add your own task or pick a checklist in **Ideas**. Only categories with tasks appear. Swipe between them. The same Ideas button offers starters in Budget, Guests, Vendors, Seating and Wedding Day.

**Navigation.** Tap or slide across the bottom shortcuts. Home stays fixed. Use **All → Customize shortcuts** to change the other three. Swipe in from the left for the full menu. Use the language switch for English or German. Changing languages preserves user edits.

## Invite a guest

| Owner’s preview | Guest’s browser |
| --- | --- |
| <img src="docs/screens/guests.png" width="300" alt="Guest invitation settings for Maybe and food preferences in the local preview"> | <img src="docs/screens/reply.png" width="300" alt="RSVP form with large Yes, No and Maybe options and an optional food field"> |

1. In **Guests**, expand a person or family and select **Invite · RSVP** for the intended guest. Add an optional phone number in Edit. Use a plus sign and country code for direct WhatsApp addressing.
2. Choose whether to allow **Maybe** and ask for food requirements. **Preview invitation** works offline. A live link requires the wedding owner to sign in to a shared plan on a reachable HTTPS server.
3. Choose **Create RSVP link**. Share the QR privately or copy the link. WhatsApp and SMS open a draft. Verify the recipient before sending. The app does not import the address book. No invitation is sent automatically.
4. The guest replies in a browser without installing the app or creating an account. Their reply covers this guest and their companions. Other named family members have their own links. A decline frees assigned seats. Maybe stays pending until the owner updates the response or sends a fresh link.

Each link permits one reply within 90 days. Anyone with a copy can reply, so avoid group chats and public QR displays. Only the owner can issue, replace or revoke links. The QR and link appear only when created. Replacing a link invalidates the old one. Editing the name, family, phone, party size, attendance or meal also invalidates it. The server stores a hash of the token. Neither the guest list nor existing replies are returned by the public form. Phone numbers are owner-only. People with guest access can see food requirements, so request these only when needed. Backups contain private data.

## Run

For iPhone or Android, see the [Expo Go instructions](mobile/README.md). Live guest replies use the same server as shared weddings. The sample and private local planner never publish guest links.

Use Node 24 and npm. Run `npm ci`, then `npm run dev` and open http://127.0.0.1:5173. For the production build run `npm run build` followed by `npm start` and open http://127.0.0.1:4173. Use the exact origin shown on startup. Restart the dev server after server changes.

### Share a wedding

1. Set up a local plan. Choose **Team → Create shared workspace**. Pick a unique username and password. This copies the entire plan and history to the server. Your original browser copy remains separate. Use the cloud icon next to Team to recognize a shared session.
2. As admin, open **Team → Invite someone**. Give the person a display name and choose permissions. Copy the invitation while it is visible. Share it directly with the intended person. Anyone who gets it first can claim the membership. Unclaimed links expire after seven days.
3. The recipient opens the link and creates their own login for this wedding. Each login belongs to one wedding. The admin can invite up to five others. Unexpired invitations reserve a place. Returning members can sign in from the welcome screen or from Team on a device with a local plan.
4. In a task, use **Team member** to assign someone, even before they accept. A typed name does not grant access. Under **Team → Permissions**, change access or revoke it. Revoking removes sessions and releases assignments. Invite the person again to issue a fresh link.
5. The admin can enable **Show Activity in navigation** in Settings. This is a per-browser preference. Activity is never returned to other members.

| Permission | Available choices |
| --- | --- |
| Tasks | Hidden, view all, edit all including sections, view assigned, update assigned status and notes |
| Payments | Hidden, view or edit individual costs and totals, including the vendor name on each payment |
| Vendors | Hidden, view or edit contacts, follow-up dates, contract links and arrival status. Existing teammates start with no vendor access |
| Wedding Day | Available with full task viewing or editing rights. Arrivals additionally require vendor access |
| Total budget | Separate visibility switch. Only the admin can change settings |
| Guests | Hidden, view or edit, including names, meal information and notes. Phone numbers are owner-only |
| Seating | Hidden, view or edit. Requires guest visibility |
| Activity, invitations, backup | Admin only |

New invitations allow updates to assigned task status and notes only. Wedding roles are labels and never grant rights. The admin can use the Tasks & vendors preset or grant section access individually. All members see the couple, date, venue and currency. Keep sensitive information out of fields shared with other people. In particular, hiding the budget does not hide amounts in visible payments or task notes.

### Web planner

The welcome screen offers **Test the app** in an isolated in-memory demo. The demo includes 120 invitees counting companions, 100 confirmations, 84 assigned seats, 12 tables and a €20,000 budget. Reloading resets sample edits. Exit demo to return to the original browser plan. Team → Create shared workspace explicitly creates a separate server copy. Set VITE_DEMO=false at build time to disable it before launch.

- Enter a display name and optionally the couple, date, venue, budget and currency. Use the profile button to change settings later.
- New plans start empty. Pick a design from the palette in the header. The selected theme, including the orange and pink Bouquet palette, is saved as a browser preference.
- In Tasks, choose a chapter or name your own before adding tasks. In Payments, open **Explore templates**. Tick individual ideas and add the selection. Payments begin unpriced. Tasks also offers a 16-item starter checklist. The checklist uses the current language and calculates deadlines once, compressing a year of milestones into a shorter engagement when needed. Changing the wedding date preserves edited deadlines.
- Custom chapters follow their tasks and disappear when no tasks use them. Progress counts in-progress tasks as 25% and half-done tasks as 50%.
- Use the dashboard to review open deadlines and export an all-day calendar snapshot. Reimporting an ICS file may create duplicates in some calendars.
- Use one currency per plan. A budget or payment locks the currency. Costs without a quote count only their recorded payments.
- A guest represents a party of up to 60 people. Auto-arrange places parties together, excludes declined invitations and adds tables as needed. Increasing capacity is opt-in. Review the actual venue layout before confirming the arrangement.

- Use **Vendors** to track a shortlist, contact details, follow-up dates, booking status and HTTPS contract links. Keep contract permissions restricted at the file host. Select the vendor name when adding a payment to link it to the record. Deleting the vendor keeps payments and their saved name.
- **Wedding Day** combines tasks and booked vendor arrivals in time order. Choose Day before or Wedding day. Link existing tasks, add new ones or mark arrivals. Unlinking keeps the original task and deadline. Focus mode hides planning controls. The schedule uses the device's local date and time for live updates. Tasks without a time appear last.
- In Guests, choose Single person or Family after selecting Add guest. Enter the full name for an individual and expand their row to view companions. Each person has a separate RSVP and meal. Use the full household name (for example, Family Sandra Lopez) and mark children on their own rows. Expand the family summary to see members and children. Reuse the same label to add relatives later. Use distinct labels for households with the same surname.
- In Seating plan, expand Still unseated to search by person or family and assign a table directly. Alternatively, choose a table shape, then assign individuals or seat the confirmed members of a family together. Drag a guest to a free numbered seat or onto another guest to swap, or select two seats by tapping or using the keyboard. Named relatives can sit separately. Unnamed companions stay with their lead guest when moving between tables. Automatic seating includes guests awaiting replies only when selected. In Floor plan, edit room corners, dimensions, rotation and fixtures in 2D. Switch to 3D to orbit, zoom or see the room from guest height with WebGL.
- Use Sort by and the direction button on lists. Payment rows show paid progress before expansion. A striped bar indicates an advance with the total still unknown. Use the chapter bar to switch chapters and see progress. Choose a chapter suggests additional topics and Add task suggests titles. Select a chapter to see its tasks, then use Ideas beside Choose a chapter to browse suggestions. Tasks default to due date order.
- Layout warnings use rotated footprints and 64-sided approximations for curved shapes. The walking gap defaults to 0.9 m after allowing 0.5 m per table edge for chairs. This is an adjustable estimate. Check actual routes and clearance at the venue.

## Storage and deployment

The production build includes a Node HTTP server and a static React client. Deploy `server-dist/`, `dist/` and `package.json` together. Start with `node server-dist/main.js` from their parent directory. Static hosting alone supports local mode only. No Supabase connection is used.

For remote invitations, configure an HTTPS reverse proxy forwarding the whole origin to a single Node process. Pass the original Origin header, disable caching and request-body logging for /api, forward /rsvp to the Node server, and set these runtime environment variables on the server.

- `APP_ORIGIN` is the exact public HTTPS origin without a trailing slash. This controls origin checks and secure cookies. Use one dedicated origin.
- `HOST` defaults to 127.0.0.1 and `PORT` to 4173. Bind a wider interface only behind a trusted proxy. Do not expose the dev server.
- `WEDDING_DB` is a path on persistent, private storage outside web and source directories. The default is ~/.wishlist/planner.db. The database contains personal data. Protect the file, WAL, snapshots and backups. Test database recovery before serving customers. The test suite uses an isolated in-memory database.

Shared plans require connectivity, poll every five seconds and check revisions before writing. Simultaneous edits can conflict. Reload and reapply rejected changes. Permissions are checked on each server request. Revocation cannot recall copies already seen or exported. Shared data is held in memory in the browser. Sessions last up to 30 days. Sign out via Team on shared devices. Signing out can reveal a separate local plan in the same browser.

A local wedding can have up to five planned helpers on this device. Their roles do not grant remote access. Sharing copies the active plan only. Invite members and reassign tasks in the shared space. Local plans use localStorage and work offline after the service worker finishes installing. Anyone with the same browser profile and origin shares one local plan. Edit in one tab. Clearing site data or losing the device can lose the plan. Export JSON backups from Settings locally or Team as a shared admin. Restoring is local only. A JSON backup contains the plan, without login credentials or membership grants. Reassign tasks after restoring to a new workspace.

## Verification

- `npm run typecheck` and `npm test` check the frontend, server and planner logic.
- `npm run build` generates both bundles and a versioned offline cache list.
- `npx playwright install chromium` then `npm run e2e` exercises the build on desktop and phone layouts. To use installed Edge, set `PW_CHANNEL=msedge`.
- `python -m pip install -r tests/requirements-dev.txt` then `python -m pytest tests` checks repository health.

## Release boundaries

This is a self-hosted beta. Registration is open to people who can reach the server. Before public launch, add enrollment controls, password recovery, account deletion, operational monitoring, backup and retention policies, and production abuse protection. The in-process login limit is shared by clients behind one proxy. Test on physical iOS and Android devices. There is no billing integration.

Keep the repository and history private. Earlier revisions and the original source list contain personal planning information. Never serve a repository checkout as a static directory.
