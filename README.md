# HaShalom Bakery | Website & Ordering Catalog

A responsive showcase and ordering website for **HaShalom Bakery** (`מאפיית השלום`), designed with full Hebrew (`RTL`) support and a warm, rustic aesthetic.

## Live Demo

- **Production:** [https://hashalom-bakery.vercel.app](https://hashalom-bakery.vercel.app)

## Key Features

- **Dynamic Product Catalog (Google Sheets):** Products, prices, descriptions, images, and availability are fetched automatically from a published Google Sheets CSV — no database or redeployment needed for menu updates.
- **Hebrew Out-of-Stock Management:** Mark items as unavailable (`אזל` / `לא זמין` / `לא` / `false`) directly in Google Sheets to display an "אזל להיום" badge and disable ordering without deleting rows.
- **Live Store Status Banner:** A full-width top announcement bar automatically switches between Open and Closed states based on `Asia/Jerusalem` timezone and operating hours.
- **Interactive Filtering & Persistent Cart:** Browse baked goods by category, adjust quantities in a slide-out cart drawer, choose between home delivery or self-pickup, and preserve the cart across reloads using `localStorage`.
- **Automated Order Submission (Make.com & Telegram):** Formats order summaries, totals, and customer details and sends them via a Make.com webhook to Telegram, with duplicate-submit protection and an in-app confirmation screen.
- **Accessibility Statement & Keyboard Support:** Includes a dedicated Accessibility Statement modal in the footer and `Escape` key support for closing drawers and modals.
- **Responsive Design & Fallback:** Optimized for mobile and desktop screens, with a local backup catalog in case the remote CSV fails to load.

## Getting Started / Configuration

1. Open `index.html` in any web browser (or deploy directly as a static site via Vercel).
2. **Order Webhook:** Update the `MAKE_WEBHOOK_URL` variable inside the `<script>` tag in `index.html`.
3. **Google Sheets Integration:** Publish your spreadsheet to the web as a `.csv` file (`File → Share → Publish to web`), then paste the resulting URL into the `SHEET_CSV_URL` variable inside `index.html`.

### Expected Google Sheet Columns

`id` | `name` | `category` | `price` | `description` | `image` | `available`

- Set `available` to `false`, `אזל`, `לא`, or `לא זמין` to mark an item as out of stock for the day without deleting its row.
