# Lightning Out — Flow Host

Embeds a Salesforce Screen Flow on an external web page using Lightning Out. The host page is a single static `index.html` — drop it on any web server, static host, or CDN.

Based on [Ryan Mercer's UnofficialSF article](https://unofficialsf.com/36000-point-slamdown-from-ryan-mercer-you-can-now-create-web-to-case-that-supports-case-attachments/).

## Architecture

```
+---------------------+         +-----------------------------+
|   External Host     |         |   Salesforce Org            |
|                     |         |                             |
|  index.html         |-------->|  Sites / Experience Cloud   |
|   |- lightning.out.js         |   |- embedFlowInExternal...App|
|   |- $Lightning.use()         |       |- embedFlowInExternal..|
|                     |         |           |- lightning:flow  |
|                     |<--------|               |- Your Flow   |
+---------------------+         +-----------------------------+
```

The host page is fully static — any of these work:

- A static file server (`npx serve`, `python -m http.server`, nginx, Apache)
- A static hosting service (GitHub Pages, Netlify, Cloudflare Pages, S3 + CloudFront, Azure Static Web Apps, etc.)
- A subdirectory of an existing site
- Embedded inside another page via an iframe

## Setup

The walkthrough below is end-to-end. Do the steps in order — later steps depend on values produced earlier.

### Prerequisites

- A Salesforce org you can edit (Developer Edition, Sandbox, or Production with admin rights).
- **My Domain** deployed to users. `Setup → My Domain` — the **Deployment Status** must read *Deployed to Users*. Lightning Out and Sites both require this.
- The `sf` CLI authenticated to the org you intend to deploy to (`sf org login web --alias YOUR_ORG_ALIAS`).
- A **Screen Flow** you want to embed. If you don't have one, create a trivial one first (`Setup → Flows → New Flow → Screen Flow`) so you have something to point at.

### 1. Deploy Salesforce Components

From the repo root:

```bash
sf project deploy start \
  --source-dir force-app/main/default/aura/embedFlowInExternalWebsite \
  --source-dir force-app/main/default/aura/embedFlowInExternalWebsiteApp \
  --target-org YOUR_ORG_ALIAS
```

Verify in Setup:

- `Setup → Lightning Components` — `embedFlowInExternalWebsite` should appear.
- The bundle includes the Aura app `embedFlowInExternalWebsiteApp` that extends `ltng:outApp` and implements `ltng:allowGuestAccess`. This is what makes it usable from an external page.

### 2. Create a Salesforce Site

You have two options. Pick **one** — Classic Sites is simpler; Experience Cloud is the modern path. Both work for Lightning Out.

#### Option A — Classic Sites (simplest)

1. `Setup → User Interface → Sites and Domains → Sites`.
2. If prompted, register a domain (e.g. `yourcompany-dev-ed.my.salesforce-sites.com`) and accept the terms. **This is one-time per org and cannot be changed.**
3. Click **New**.
4. Fill out:
   - **Site Label**: `Flow Host`
   - **Site Name**: `flowhost` (becomes part of the URL)
   - **Active Site Home Page**: any page (it isn't used — Lightning Out is loaded by URL, not by the home page). The standard `Under Construction` template is fine.
   - **Active**: checked.
5. Save.
6. Back on the Sites list, copy the **Site URL**. It looks like `https://yourcompany-dev-ed.my.salesforce-sites.com/flowhost`. Save this for step 5.
7. Click the Site Label to open it, then click **Public Access Settings** at the top. This opens the **Site Guest User profile** — keep this tab open for step 3.

#### Option B — Experience Cloud (Digital Experiences)

1. `Setup → Feature Settings → Digital Experiences → Settings`. Make sure **Enable Digital Experiences** is checked and a domain is set. Save.
2. `Setup → Digital Experiences → All Sites → New`.
3. Pick the **Build Your Own (LWR)** or **Build Your Own (Aura)** template. (LWR works; the Lightning Out call happens client-side regardless of template.)
4. Name it `Flow Host`, URL suffix `flowhost`. Create.
5. In **Builder**, click **Settings → General** and set the site to **Public** (guests can access).
6. **Settings → Security & Privacy**: set **Security Level** to *Relaxed CSP* (or add the host page origin under **Trusted Sites for Scripts** — see step 4b).
7. **Publish** the site, then in `Setup → Digital Experiences → All Sites`, click **Activate** in the row's dropdown.
8. Copy the **URL** column value. It looks like `https://yourcompany.my.site.com/flowhost`. Save it for step 5.
9. From the site row, click **Workspaces → Administration → Pages → Go to Force.com**, then **Public Access Settings**. This opens the **Site Guest User profile** — keep this tab open for step 3.

> The Guest User profile is unique per site. Don't confuse it with a regular profile of the same name.

### 3. Grant the Guest User Access to Your Flow

The Site's Guest User must be able to **run the flow** and **read/write the objects + fields** the flow touches. There are three sub-tasks, all on the Guest User profile from step 2.

#### 3a. Flow access

Modern orgs (Spring '23+) override profile-level Flow access with **Flow Distribution**.

1. `Setup → Flows` → open your Screen Flow → click **Show Advanced** (or **Edit Flow Properties**).
2. In the **API Version for Running the Flow** row, confirm the version is current.
3. Set **How to Run the Flow** to **System Context With Sharing — Enforces Record-Level Access**, *unless* you have a specific reason to use System Context Without Sharing. For guest-facing flows, **User Context** is safest if your flow can run with the limited Guest User permissions.
4. Save and **Activate** the flow.
5. Still in the flow detail view, click the **Flow Distribution** sub-tab (older UI: **Flow Properties → "Who can run this flow"**).
6. Add the **Site Guest User profile** to the allowed list. The profile name usually looks like `Flow Host Profile` (Classic Sites) or `Flow Host Public Site Guest User` (Experience Cloud).

If your org doesn't show **Flow Distribution**, fall back to the profile route: on the Guest User profile, scroll to **Flow Access** and enable your specific flow.

#### 3b. Object and field permissions

On the Site Guest User profile from step 2:

1. **Object Settings** (or the legacy "Object Permissions" section).
2. For every object the flow reads/creates/updates: enable the corresponding CRUD action (Read, Create, Edit, Delete).
   - Example for a Web-to-Case style flow: `Case` → Read + Create.
   - Avoid granting more than the flow needs. Guest User is internet-exposed.
3. **Field-Level Security**: enable **Visible** for every field the flow touches (inputs and outputs). Leave the rest hidden.

You can do the same via a **Permission Set** assigned to the Guest User instead of editing the profile — usually cleaner. Create a permission set, grant it the object/field/flow access, then in `Setup → Digital Experiences → All Sites → ` your site → **Administration → Permission Sets**, assign it to the Guest User.

#### 3c. Sharing (only if your flow queries existing records)

If the flow reads existing records (not just inserts new ones), the Guest User needs **sharing access** too.

1. `Setup → Sharing Settings`. Confirm the relevant object's org-wide default isn't `Private` for guests — or if it is, create a **Guest User Sharing Rule** (`Sharing Settings → ` *Object* **Sharing Rules → New** → Based on **Guest User**).
2. Salesforce blocks owner-based sharing rules from including guest users; only criteria-based or "Guest User Access, based on Criteria" rules are allowed.
3. If the flow only **creates** records (no reads of pre-existing data), you can skip this sub-step.

> Salesforce's "Secure guest user record access" critical update is permanently on. Guests cannot see records unless explicitly shared.

### 4. Configure CORS and CSP

The browser will block the call from your host page to Salesforce unless **two** things are allowed: CORS (who can call the Site) and, for Experience Cloud, CSP (what scripts the Site can interact with).

#### 4a. CORS Allowed Origins

1. `Setup → Security → CORS` → **New**.
2. **Origin URL Pattern**: enter the *exact origin* (scheme + host + optional port) of the page that will load `index.html`.
   - Production: `https://your-host.example.com`
   - Local dev: `http://localhost:3000`
   - Add a separate entry per origin. Wildcards (`https://*.example.com`) are supported in newer API versions.
3. Save. Add one entry per host you'll embed from.

Common mistakes:

- Trailing slash → invalid. Use `https://example.com`, not `https://example.com/`.
- Including a path → invalid. CORS is origin-only.
- Forgetting `http://localhost:3000` during development → silent CORS error in the devtools console.

#### 4b. CSP Trusted Sites (Experience Cloud only)

If you used Option B (Experience Cloud) and *did not* set Security Level to *Relaxed CSP*:

1. `Setup → Security → CSP Trusted Sites → New Trusted Site`.
2. **Trusted Site Name**: `flow_host_origin`
3. **Trusted Site URL**: `https://your-host.example.com`
4. **Context**: select your Experience Cloud site (not "All").
5. Check **Allow site for connect-src**, **frame-src**, and **script-src** depending on how you embed (script-src for inline scripts; frame-src if your host page sits inside an iframe).
6. Save.

Classic Sites skip this — there's no per-site CSP for them.

### 5. Update Host Page Config

Open `public/index.html` and find the `CONFIG` block near the bottom of the file:

```js
// -- CONFIG ----------------------------------------------
const SF_SITE_URL  = 'https://mydomain.my.site.com/flowhost';
const FLOW_API_NAME = 'FLOW_API_NAME';
// --------------------------------------------------------
```

Replace **both** values with the ones from your org:

#### `SF_SITE_URL` — your Salesforce Site base URL

This is the public URL of the Site you created in step 2. It is **not** your `*.lightning.force.com` org URL.

- **Classic Sites**: `Setup → Sites → ` your site → copy the value under **Site URL**. It usually looks like:
  ```
  https://yourdomain.my.salesforce-sites.com
  ```
- **Experience Cloud / Digital Experiences**: `Setup → Digital Experiences → All Sites →` your site → copy the **URL** column. It usually looks like:
  ```
  https://yourdomain.my.site.com/flowhost
  ```
  Include the path segment (e.g. `/flowhost`) if the site has one.

Do **not** include a trailing slash. The bootstrap code appends `/lightning/lightning.out.js` to this value.

#### `FLOW_API_NAME` — the API name of the Screen Flow to embed

This is the developer name of the Flow, not its label.

- `Setup → Flows →` open your flow → click the gear icon / view properties → copy the **API Name** (sometimes shown as **Unique Name**). Example: `Web_to_Case_with_Attachments`.

The component only handles **Screen Flows**. Autolaunched and record-triggered flows will not render.

#### Quick verification

After saving the file:

1. Open `public/index.html` in a browser (via `npm run dev` or any static server).
2. You should see "Loading flow..." then your flow's first screen.
3. If it sticks on loading, open the browser devtools console — common errors:
   - `Failed to load lightning.out.js` → `SF_SITE_URL` is wrong or the Site is inactive
   - `CORS` error → origin not allowed in step 4
   - `INVALID_FLOW` / `No such flow` → `FLOW_API_NAME` typo, or Guest User lacks Flow access (step 3)

### 6. Deploy the Host Page

The `public/` directory is a static site — deploy it however you prefer. Examples:

```bash
# Local quick test
npx serve public

# Push public/ to any static host (GitHub Pages, Netlify, Cloudflare Pages, S3, nginx, etc.)
```

## Local Development

```bash
npm run dev
# Serves public/ at http://localhost:3000
```

## Embedding Into An Existing Site

`public/index.html` is a standalone reference page. To drop the flow into an existing site, copy just the pieces you need out of it.

### Option A — Inline the snippet into your own page

1. Open `public/index.html`.
2. Copy the **container element** into your page wherever you want the flow to render:
   ```html
   <div id="lightning-container">
       <div id="loading-msg">Loading flow...</div>
       <div id="error-msg"></div>
       <div id="flowLocator"></div>
   </div>
   ```
3. Copy the **two `<script>` blocks** at the bottom of `index.html` (the `CONFIG` block and the bootstrap block) into your page, just before `</body>`.
4. Update `SF_SITE_URL` and `FLOW_API_NAME` to match your org.
5. (Optional) Lift the CSS from the `<style>` block in `index.html` if you want the same styling, or replace it with your own.
6. Make sure the page's origin is added to **Setup → CORS** in Salesforce (see step 4 above).

That's it — Lightning Out only needs:

- A container `<div>` with a known id (default: `flowLocator`)
- `lightning.out.js` loaded from your Salesforce Site
- A `$Lightning.use(...)` call that mounts `c:embedFlowInExternalWebsiteApp`

### Option B — Embed via an iframe

If you can't paste scripts into the host page (CMS restrictions, sandboxed environment, etc.), host `index.html` somewhere reachable and embed it:

```html
<iframe
    src="https://your-host.example.com/path/to/index.html"
    width="100%"
    height="700"
    style="border:0;"
    title="Salesforce Flow">
</iframe>
```

The host page's origin (not the iframe parent's) is what must be added to Salesforce CORS.

### Notes

- Only one Lightning Out app can be bootstrapped per page load. If you need multiple flows on the same page, render them inside the same `$Lightning.use` callback by calling `$Lightning.createComponent` more than once, each targeting a different container id.
- The `flowApiName` is passed as a component attribute — you can drive it dynamically from query string, data attribute, or any client-side value.
- Lightning Out injects its own DOM and CSS. Scope your own styles (or use the included `#lightning-container` wrapper) to keep its fixed-position overlays contained.

## File Structure

```
.
├── public/
│   └── index.html              # Host page (deploy anywhere)
├── force-app/
│   └── main/default/aura/
│       ├── embedFlowInExternalWebsite/     # Aura component (wraps flow)
│       └── embedFlowInExternalWebsiteApp/  # Lightning Out app
├── sfdx-project.json
└── package.json
```

## Security Notes

- The Flow API name is visible in the page source — always restrict flow access via profiles/permission sets
- Run flows in **User Context**, not System Context
- Only grant the Guest User the minimum permissions needed
- CORS restricts which domains can call your Salesforce Site
