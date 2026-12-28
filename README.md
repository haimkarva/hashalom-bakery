# HaShalom Bakery | Website & Ordering Catalog

A responsive showcase and ordering website for **HaShalom Bakery** (`מאפיית השלום`), designed with full Hebrew (`RTL`) support, live menu synchronization, and server-verified order submission.

## Live Demo

- **Production:** [https://hashalom-bakery.vercel.app](https://hashalom-bakery.vercel.app)

## Key Features

- **Live Menu & Availability Sync (`/api/menu`):** Fetches categories, products, prices, images, and availability from `/api/menu` (`cache: "no-store"`), with visibility-aware polling (every 5 minutes while visible), manual refresh, and automatic cart reconciliation.
- **Out-of-Stock Enforcement (`OUT_OF_STOCK`):** Flags unavailable items inside the cart drawer, shows a top banner with one-click removal ("הסר פריטים שאזלו"), scrolls to the top of the drawer, disables `#submit-order-btn`, and marks unavailable cards on the menu.
- **Self-Pickup Mode & Price Guardrails:** Currently configured for self-pickup (`ENABLE_DELIVERY = false`, free pickup) with delivery toggle support in code, client-side `PRICE_MISMATCH` reload handling, and duplicate-submit protection.
- **Draft Clearing & Printable Receipt:** Two-step confirmation on **נקה סל** (resets on drawer close or timeout), `localStorage` persistence, order confirmation screen with formatted order codes (`HS-...`), and `@media print` receipt styling.
- **Live Store Status Banner:** Full-width top bar switching between Open and Closed states using `Asia/Jerusalem` time and bakery hours.
- **Accessibility & Security Basics:** Semantic RTL structure, `Escape` key closing for modals/drawers, Accessibility Statement modal, HTML escaping, and HTTP/HTTPS image URL sanitization.

## Architecture & Trade-offs

The current release keeps the storefront in a single `index.html` file to avoid build-tool and bundler overhead while stabilizing the UX and API contracts (`/api/menu` and `/api/orders`). Inside the file, logic is still separated into clear responsibilities (menu polling, cart state/totals, receipt rendering, and input sanitization). When adding features like a bakery back-office, unit tests, or multi-developer collaboration, the next step is splitting into a componentized framework (e.g., Next.js + TypeScript) with dedicated API and cart modules.

## Backend Contract

- `GET /api/menu` — Returns `{ categories: [{ id, label }], products: [{ id, name, category, price, description, image, available, tag? }] }`.
- `POST /api/orders` — Validates items, recalculates totals server-side, and returns `{ success: true, orderNumber?, subtotal?, deliveryFee?, total? }` or structured errors such as `OUT_OF_STOCK` (`unavailableIds` / `unavailableNames`) and `PRICE_MISMATCH`.

## Configuration & Deployment

1. Host `index.html` behind a server or reverse proxy that exposes `/api/menu` and `/api/orders` (or deploy via Vercel with matching API routes).
2. Review constants at the top of the inline `<script>` in `index.html`:
   - `MENU_API_URL` (default: `"/api/menu"`)
   - `MENU_POLL_INTERVAL_MS` (default: `5 * 60 * 1000`)
   - `ENABLE_DELIVERY` (default: `false`) & `DELIVERY_FEE` (default: `20`)
   - `BAKERY_NAME`
3. Replace placeholder footer/accessibility contact details (address and phone number) before public launch.
