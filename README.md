# Apex | SafeRoute

A Bengaluru evacuation **simulator**. All facilities, capacities, incident reports, hazard boundaries, route examples and alert timings are demonstration data. The app cannot dispatch help. Never rely on it for real evacuation directions. The separate phone link for [112 in India](https://www.india.gov.in/directory/helpline) opens a real dialler.

## Run on Windows

1. Extract the whole ZIP. Keep the frontend and backend folders together.
2. Use Node.js 22.16 or a newer LTS release. There are no npm packages to install.
3. Double-click **Start-Apex.cmd**. Keep the server window open. The dashboard opens at http://127.0.0.1:4173/ by default. A second launch reopens the running copy. If another app holds that port, Apex automatically selects a free port and opens the correct address. If the browser does not open, use the address printed in the terminal.
4. Press Ctrl+C in that window to stop. Your drill data stays in backend/apex.sqlite.

For another operating system or a terminal, run `npm start` in the folder containing this README. If PowerShell blocks npm scripts, use `npm.cmd start` or `node backend/server.mjs`. Use a server instead of opening index.html directly. The Windows launcher hides experimental warnings such as the built-in SQLite notice on Node 22. These notices may appear when using the terminal.

Use `npm test` to run the in-memory tests without touching your reports. In PowerShell, change the port with `$env:PORT = "4180"` before starting.

## Try the drill

- Select **SOS**, enter a fictional location, confirm the simulation and choose **Submit demo SOS**. Choose **Track report** and **Check status**. In browser mode, use **Simulate next status** to walk through a drill. No responder is involved.
- When the server is unavailable at form open, the last 20 browser receipts (`DEMO-`) stay in that browser. They contain only the ID, incident type, timestamp and simulated status. Location and notes are discarded. Clearing site data removes the receipts. If storage is full, new reports last only until reload. These reports are never uploaded, even after reconnection.

- Browse 12 sample alerts, search by area and filter by severity or closed history. Use the arrows on the home feed to browse open alerts. On phones the navigation stays at the bottom. Pinch with two fingers to zoom a map.

- Smart Routes shows open safe points alongside the selected path. The dark-ringed flag marks your destination. Choose **Destination only** to hide other Apex facility pins while keeping alerts and closures. Street names and symbols printed on the base map remain. **Fit route** restores the route view. Open **Other safe points** to compare straight-line distances from your start or from the selected route. A short distance does not imply access or safety.
- Scroll over a map to zoom around the pointer. Use the plus and minus buttons for keyboard or touch control. Outside the map the page scrolls normally.
- In Preparedness, choose a situation to read the steps, precautions, ways to help and equipment uses. The 18 equipment checkboxes are stored only in this browser. Download all six guides to keep the guidance, blank checklists and references offline. Use your local emergency number outside India.

- Select the Apex logo to replay the drawing. The navigation and actions stay available during the animation. Reduced motion is respected.
- Start evacuation opens the route planner. Keep MG Road Metro Plaza and Shivajinagar Relief Centre for the example. Select a mode and calculate. Online alternatives depend on the routing service. The planner flags intersections with sample closure and alert circles. It cannot guarantee a safe or step-free road. Step-free filtering applies only to entrances.
- Live Map supports place and coordinate searches, filters, drag, zoom and optional GPS. Select an empty map point for a new start. The home sketch and the offline background are illustrative. Full street tiles require internet.
- Choose Sign in and use a local demo role. Residents can submit a fictional SOS, responders can update progress and availability, and admins can assign incidents, export CSV, manage locations and post or close alerts. Anonymous reports can be tracked by their ID. Use separate tabs or browser profiles to compare roles. Data refreshes every 15 seconds while visible. Use Refresh for an immediate staff update.
- The sample location is MG Road, not device GPS. Do not use personal details. Connected SOS records (IDs starting with SOS-) persist with any coordinates you explicitly include. All demo staff can view all reports. Registration has no email verification or password recovery.
- Preparedness lets you download a text guide for offline reading. The homepage contains its own artwork, icons, styles, sample data and scripts. It uses installed fonts. External map features need internet.
- Open Help & privacy > Page load timings to see when the first response byte, visible content, controls and data arrived. The page records these numbers locally for the current navigation. Restart the local server after editing frontend files to rebuild its in-memory homepage.

## Host the API on Render

Use this folder as your Git repository root, including the supplied .gitignore. Do not commit databases, passwords or secrets.

1. Create a Node Web Service using root directory `backend`, build command `node --check server.mjs`, start command `node server.mjs`, and health path `/api/health`. You can instead use the included render.yaml Blueprint.
2. Set NODE_ENV to production and NODE_VERSION to 22.16.0 or a newer supported LTS. Render supplies PORT. The backend binds to 0.0.0.0 on Render. Local demo-role shortcuts are disabled.
3. Set FRONTEND_ORIGIN to the exact production Vercel origin, e.g. `https://your-app.vercel.app` with no trailing slash. If you do not yet have a domain, start with `https://placeholder.invalid` and update the setting once Vercel assigns the real origin. A comma-separated allowlist is supported.
4. Set ADMIN_EMAIL, ADMIN_PASSWORD, RESPONDER_EMAIL and RESPONDER_PASSWORD as private Render environment variables. Use different test email addresses and unique randomly generated passwords of 12–128 characters. Accounts are seeded only if missing. Changing the variable later does not rotate an existing account password. Never expose these variables to Vercel.
5. Verify the Render service URL followed by /api/health returns {"ok":true}. Copy only the HTTPS origin for the next step.

**Storage** — The default SQLite database is temporary on Render's ephemeral filesystem. For data across restarts and deploys, attach a persistent disk on a supported paid plan, mount it at /var/data, and set DB_PATH to /var/data/apex.sqlite. Use one instance only. A free service may need time to wake up. While disconnected the frontend uses the browser drill. Reopen SOS after connection to submit a new server report. If the connection drops during submission, server delivery may be uncertain. The optional browser simulation is separate.

## Host the frontend on Vercel

1. Import the same repository. Leave the root at the repository root or select `frontend`. Both include a Vercel configuration for the Other preset.
2. For a standalone browser demo, leave API_URL unset. To enable server reports and accounts, set the public environment variable API_URL to the Render HTTPS origin, e.g. `https://your-apex-api.onrender.com`. Do not append /api or include credentials.
3. Vercel builds the frontend and serves `frontend/dist`. The build writes the API origin to dist/config.js. The source config.js stays set to same-origin for local runs.
4. Deploy and make sure FRONTEND_ORIGIN on Render matches the final Vercel origin. Update and restart Render if necessary. After changes to API_URL, rebuild Vercel. Look for “Demo connected” in the footer. Try a fictional SOS and verify it in the staff dashboard.

## Limits and external services

This is a low-traffic development project. It has no verified emergency feeds, audited access controls, guaranteed route availability or integration with dispatch. Do not use it as a public safety system. Accounts and incident data are for drills. Use a managed identity provider, account recovery, robust abuse controls, consent and retention policies, a reliable database and verified local data before considering wider deployment.

The browser requests map tiles from OpenStreetMap. Explicit online searches send a query to Nominatim. Route calculations send the start and end coordinates to routing.openstreetmap.de, which may log them. No map API key is required for this demo. Review usage limits and move to suitable providers before scaling.

- [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [Tile usage](https://operations.osmfoundation.org/policies/tiles/) · [Nominatim usage](https://operations.osmfoundation.org/policies/nominatim/)
- [Routing service](https://routing.openstreetmap.de/about.html) · [Fix the map](https://www.openstreetmap.org/fixthemap)
- [Render web services](https://render.com/docs/web-services) · [Render disks](https://render.com/docs/disks) · [Vercel configuration](https://vercel.com/docs/project-configuration/vercel-json)

The local and frontend seed files are mirrored for fast initial loading. When customizing the drill, update both sample.json files. Existing SQLite databases retain their own records. Manage those from the control room or choose a fresh DB_PATH for a new exercise.
