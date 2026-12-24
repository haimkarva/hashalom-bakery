# HaShalom Bakery | Website & Ordering Catalog

A responsive showcase and ordering website for **HaShalom Bakery** (`מאפיית השלום`), designed with full Hebrew (`RTL`) support and a warm, rustic aesthetic.

## Live Demo

- **Production:** [https://YOUR-SITE.vercel.app](https:// hashalom-bakery.vercel.app)

## Key Features

- **Dynamic Product Catalog (Google Sheets):** Products, prices, descriptions, images, and availability are fetched automatically from a published Google Sheets CSV — no database or redeployment needed for menu updates.
- **Interactive Filtering:** Browse baked goods by category.
- **Slide-out Shopping Cart (Drawer):** Adjust quantities and choose between home delivery or self-pickup.
- **Direct WhatsApp Ordering:** Automatically formats the order summary, quantities, and customer details into a ready-to-send WhatsApp message.
- **Responsive Design:** Optimized for both mobile and desktop screens.
- **Fallback Support:** Includes a local backup array in case the remote CSV fails to load.

## Getting Started / Configuration

1. Open `index.html` in any web browser (or deploy directly as a static site via Vercel).
2. **WhatsApp Number:** Update the `WHATSAPP_PHONE` variable at the top of the `<script>` tag inside `index.html`.
3. **Google Sheets Integration:** Publish your spreadsheet to the web as a `.csv` file (`File → Share → Publish to web`), then paste the resulting URL into the `SHEET_CSV_URL` variable inside `index.html`.

### Expected Google Sheet Columns

`id` | `name` | `category` | `price` | `description` | `image` | `available`

- Set `available` to `false` to temporarily hide an out-of-stock item without deleting its row.
