# Portal dashboard UI

The four dashboards share the existing navigation and language switcher. Each first screen focuses on the next action.

- **Donor** shows the active donation beside the impact ring on wide screens and above it on mobile. The ring tracks donor score and its centre shows recorded meals. Repeat a post from the recent gallery or its details page. A repeated draft has separate session storage and starts without the previous submission key, times, photos or safety confirmations.
- **NGO** displays the list and approximate map side by side. Mobile starts on the list with a map toggle. Sort by pickup cutoff or approximate distance. Active cards link to the relevant reservation, handover, receipt or distribution task.
- **Rider** shows the current route, stops, contact actions and a shortcut to the mission page. If a saved pin is missing, the stop names remain available. In landscape the mission shortcut moves beside the deadline to stay clear of the navigation dock.
- **Admin** shows the priority queue before the trend chart and latest updates. The queue opens existing dialogs for reports, rescues and account decisions. Unclaimed batches expand to show their title and cutoff.

The volunteer offer component resets its offer during a guarded render when duty
eligibility or identity changes. Its effect synchronizes polling and its current
offer reference. It does not synchronously set React state inside the effect.

Validation commands

```sh
npm run lint
npm run typecheck
node --import tsx --test tests/*.test.ts
npm run build
npm run test:auth
npm run test:portals:browser
npm run test:role-ui:browser
npm run test:admin:browser
npm run test:journey:browser
```

On Linux, set `PLAYWRIGHT_EXECUTABLE_PATH=/usr/bin/chromium` for the portal test when
using system Chromium. Windows defaults to Microsoft Edge. The test uses an
isolated database schema, checks both languages and six viewport sizes, exercises
history with the keyboard, validates real meal totals, checks touch targets and
verifies initial-error and failed-refresh recovery.

Existing donor, NGO and rider-offer browser scenarios also cover posting,
claiming, handovers, duty changes, competing riders and repeated acceptance.

Run the dedicated workflow checks separately in PowerShell on Windows after the production build. Each command uses an isolated schema.

```powershell
$env:PLAYWRIGHT_CHANNEL = "msedge"
$env:RUN_RECOVERY_BROWSER = "1"
node --test --test-name-pattern="browser recovery dashboards" tests/auth.integration.test.mjs
$env:RUN_RIDER_MOBILE_WORKFLOW_BROWSER = "1"
node --test --test-name-pattern="browser rider mobile workflow" tests/auth.integration.test.mjs
$env:RUN_NGO_DASHBOARD_BROWSER = "1"
node --test --test-name-pattern="browser NGO dashboard" tests/auth.integration.test.mjs
npm run test:donor-mobile:browser
```

The recovery test checks all four dashboards at 320, 390, 768 and 1440 pixels. Screenshots are written to the ignored `.local-postgres/dashboard-recovery/` directory.
