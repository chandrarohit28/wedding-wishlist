# WishList on iPhone and Android

From the repository root, install both dependency sets on a clean checkout.

```sh
npm ci
npm --prefix mobile ci
npm --prefix mobile start -- --go
```

For later sessions run only the last command from the repository root. In Windows PowerShell, use `npm.cmd` if script execution is disabled. Put the phone and computer on the same Wi-Fi and scan the terminal QR with the iPhone camera or Expo Go on Android. Keep the terminal open. Press **r** to reload or **Ctrl+C** to stop. After changes to shared screens, run `node tools/mobile.mjs` before reloading.

[See the illustrated walkthrough](../README.md#try-the-mobile-app). [Guest invitations and privacy](../README.md#invite-a-guest) covers the separate, single-use QR code for each guest.

Open the Expo project on a compatible device. Select **Explore a sample wedding** or **Beispielhochzeit ansehen** on the welcome screen for the existing 120-guest example. Demo edits last until you exit the demo or restart the app. A new local plan starts with the form below the sample link.

## How the app works

Expo Router hosts a single planner WebView. The drawer and shortcut bar share the same live plan. Swipe from the left edge or choose All to open the drawer. Customize shortcuts stores three choices on the device. Demo edits last until restart. Device plans use WebView storage, separate from Safari and Expo Go installations on other phones. Back up the plan before changing the workspace origin.

The current screen sends language, theme, permissions, modal visibility and shortcuts to the Expo layout. Switching sections can reset scroll position, filters and unfinished edits. Demo snapshots stay in memory. Device plans use WebView storage, separate from Safari, Chrome and the PWA. To transfer an existing local wedding, download a backup in the web planner and restore it from Settings on the phone.

Local and demo modes are available by default. To enable sign-in, online sharing and live RSVP links, set EXPO_PUBLIC_WORKSPACE_ORIGIN in mobile/.env.local to the trusted HTTPS origin running the existing WishList server and restart Expo. The origin also scopes device storage. Back up a local plan before changing it. Paste the invitation URL in **Sign in → Join with an invitation**. Opening an HTTPS invitation outside the app still uses the web experience. No deployment, production domain, app signing or store submission is included. Confirm the provisional app identifier app.wishlist.wedding before distribution.

## Verification

Run the following from the repository root. Rebuild the embedded document after changing shared source files. Metro watches the native files, and npm start in mobile rebuilds the document on launch.

```sh
npm run typecheck
npm test
node tools/mobile.mjs
node tools/check-mobile.mjs
node tools/check-workflows.mjs
cd mobile
npm run typecheck
npx eslint src
npx expo export --platform android --platform ios
```

The browser checks simulate the WebView, including the drawer and shortcut bar. Set WEBKIT=1 to run them in Playwright WebKit. Swipe tests dispatch synthetic touch events. Check native gesture handling on a physical phone.

Before release, check drawer and shortcut selection and safe areas on iPhone and Android, including the keyboard, back navigation, rapid switches during edits and reduced motion. Verify restart persistence, backup import and sharing, calendar handoff, workspace cookies and permissions, and 3D orbit and touch placement on hardware. Check scroll performance on the slowest target Android phone.

## Screen review

The app supports Château, Rose, Garden and Orange & Pink. Transitions respect reduced motion.

| Screen | Flag and change |
| --- | --- |
| Welcome | The sample was buried below the form. Moved it under the château image and clarified that local plans stay on this device. |
| Overview | A hidden progress element widened the page by 24 pixels. Constrained it and removed the ring that repeated the percentage. |
| Tasks | Emoji and small edit controls interrupted the task list. Used matching Lucide icons, text chapter names and larger edit targets. |
| Guests | Heavy filter shadows and a wrapping German sort row pushed families down. Flattened the filters and kept sorting on one row with an accessible label. |
| Budget | Filter decoration competed with the amounts. Removed shadows, retained the selected color and enlarged the filter targets. |
| All | Access-aware drawer with three configurable shortcuts. |
| Vendors | The search hint was cut off beside the status control. Shortened it in both languages and kept sorting together. |
| Seating and floor plan | Decorative symbols crowded the two action labels. Removed them, enlarged touch controls and suppressed the room canvas entrance animation. |
| Wedding Day | Repeated row entrances distracted from event times. Kept the next event prominent and enlarged completion targets. |
| Activity | A frame around the history competed with its rows. Removed the frame and fixed singular entry counts in both languages. |
| Settings and backups | Browser-specific storage copy was misleading on phones. Updated the copy and added a second reset confirmation after the share sheet. |
| Team and sign-in | A disconnected sign-in form would fail in local mode. Showed it only when a workspace is configured and added a way to paste invitations. |
