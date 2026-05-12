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

### 1. Deploy Salesforce Components

```bash
sf project deploy start \
  --source-dir force-app/main/default/aura/embedFlowInExternalWebsite \
  --source-dir force-app/main/default/aura/embedFlowInExternalWebsiteApp \
  --target-org YOUR_ORG_ALIAS
```

### 2. Create a Salesforce Site (if you don't have one)

1. **Setup → Sites** (classic Sites) or **Setup → Digital Experiences → All Sites**
2. Create a new site (e.g. `flowhost`)
3. Note the site URL — you'll need it for the host page and CORS

> If using Experience Cloud, make sure the site is **Active** and **publicly accessible** (or use authenticated Lightning Out — different pattern).

### 3. Configure Guest User Profile

The Site's Guest User needs:

- **Flow access**: Setup → Flows → open your flow → Flow Distribution → "Who can run this flow" → add the Guest User profile
- **Object permissions**: Whatever objects your flow reads/creates (e.g. Case: Create)
- **Field-level security**: Only the fields your flow uses

### 4. Add CORS Allowed Origin

**Setup → CORS → New**

Add the origin where you will host `index.html`:
```
https://your-host.example.com
```

Also add `http://localhost:3000` (or whichever port you use locally) for development.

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
