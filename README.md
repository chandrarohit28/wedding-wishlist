# WishList

A German and English wedding planner for one browser. The production build runs offline after its service worker finishes installing. Host the contents of `dist/` at the root of a dedicated HTTPS origin. Use localhost for development.

## Getting started

Use Node 24 and npm. Run `npm ci`, then `npm run dev`.

- Enter a display name and optionally the couple, date, venue, budget and currency. Use the profile button to change settings later.
- New plans start empty. Pick a design from the palette in the header. Château, Rose and Garden are saved as browser preferences.
- In Tasks, choose a chapter or name your own before adding tasks. In Payments, open **Explore templates**. Tick individual ideas and add the selection. Payments begin unpriced. Tasks also offers a 16-item starter checklist. The checklist uses the current language and calculates deadlines once, compressing a year of milestones into a shorter engagement when needed. Changing the wedding date preserves edited deadlines.
- Custom chapters follow their tasks and disappear when no tasks use them. Progress counts in-progress tasks as 25% and half-done tasks as 50%.
- Use the dashboard to review open deadlines and export an all-day calendar snapshot. Reimporting an ICS file may create duplicates in some calendars.
- Use one currency per plan. A budget or payment locks the currency. Costs without a quote count only their recorded payments.
- A guest represents a party of up to 60 people. Auto-arrange places parties together, excludes declined invitations and adds tables as needed. Increasing capacity is opt-in. Review the actual venue layout before confirming the arrangement.

## Data and recovery

The display name labels activity. It provides no access control. Everyone with the same browser profile and origin shares one plan.

- The Timeline includes Day before and Wedding Day chapters plus other tasks due on those dates. Link an existing task to either day to override automatic placement. Unlinking hides the task from the timeline while keeping its chapter and deadline. Times sort within each day.
- In Seating plan, use **Assign guests** on a table to search available parties or move guests from another table. Switch to Floor plan to set hall dimensions in metres and move tables by dragging or using arrow keys. Use **Edit room shape** to select a preset or move, add and remove corners. The grid represents metres. Arrow keys move a selected corner by 10 cm. A single outline supports up to 100 corners. Click a table to assign or remove guests and choose its shape, dimensions and rotation. Guest changes take effect immediately. Use **Apply layout** to confirm geometry. Add a dance floor, stage, bar, entrance, buffet, DJ booth or custom object using the toolbar. Footprints follow the metre grid. Seat dots and labels are illustrative. Placement checks centres only, so review edges, overlaps and clearance manually.
- Use Settings → Start fresh to replace an old plan after confirmation. This triggers a backup download. Check that you have a saved backup first if you need to keep the plan.
- The last 200 activity entries are kept. Existing saves retain their records, including any old sample entries.

The plan lives in localStorage. Clearing site data, private browsing or losing the device can lose the plan. Export JSON backups from Settings and protect these files like the original guest list. Restoring replaces the plan after validation and confirmation. To move a plan to a new browser, enter a display name there, open Settings and restore the file.

Edit in one tab. A stale tab warns and refuses a write when it sees different saved data. Export unsaved work before reloading. Simultaneous writes are not transactional.

## Verification

- `npm run typecheck` and `npm test` check types and unit tests.
- `npm run build` generates the production bundle and versioned offline cache list. Deploy the build as a unit and allow revalidation of sw.js.
- `npx playwright install chromium` then `npm run e2e` exercises the build on desktop and phone layouts. To use installed Edge, set `PW_CHANNEL=msedge`.
- `python -m pip install -r tests/requirements-dev.txt` then `python -m pytest tests` checks repository health.

## Before selling hosted access

This version has no account system, cloud sync, billing or managed recovery. For a hosted multi-customer service, implement authenticated membership and wedding-level permissions, test isolation between customers, add server-side backups and recovery, and define retention, deletion and support processes. Test on physical iOS and Android devices before launch.

The app does not connect to Supabase. The legacy SQL script revokes access to its old shared tables when applied. Review existing consumers before running it on a live database. Changing this repository does not change deployed permissions.

Keep the source repository and its history private. Earlier revisions include personal planning data. Publish only the built app.
