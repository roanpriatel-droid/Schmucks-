# Needs Real-World Input

## Margin floor 2026-11-30 — Shopify admin steps still to run (read first)

Goal: **no order nets under 35%** after Printify cost, the shipping Printify
bills us, and payment fees. Checked with `node scripts/store-setup/margin-check.mjs`
(offline; exits 1 if any order in any region at any basket size is under the
floor, every shirt costed as the dearest size, 3XL).

What the Printify API showed (2026-11-30): shirts cost **$10.85 (S–XL), $12.70
(2XL), $13.91 (3XL)** — not the $10.65 older docs quote — against a flat $42.
Printify's shipping calculator bills **$5.35 + $2.40 each** for the US, not the
$4.95 the store charged.

Old rules, worst case 28.3% (Canada, 4+ shirts: free shipping absorbed
$9.69 + $4.39 per extra shirt, on top of 30% off). New rules, worst case
**40.9%** (Australia, 4 shirts):

1. Free shipping is **US only**, from **$90** after Stack & Save (three shirts).
   Canada pays Printify's rate like everyone else.
2. Top Stack & Save tier **25%** (was 30%). 2 = 10%, 3 = 20% unchanged.
3. US shipping charged at **$5.35 + $2.40** (was $4.95).

The storefront code and copy already say this. **Shopify does not yet** — until
these run, the live checkout still has the old discounts and rates, so deploy
the code and run them together (needs the Admin token in `scripts/store-setup/.env`):

```bash
node scripts/store-setup/apply.mjs --only=none --stack-and-save --free-shipping            # dry run
node scripts/store-setup/apply.mjs --only=none --stack-and-save --free-shipping --apply    # creates 4+ @ 25% and US $90, deletes the old 30% / $50 / CA $75 discounts
node scripts/store-setup/shipping-profile.mjs --fix-us-rates                               # dry run
node scripts/store-setup/shipping-profile.mjs --fix-us-rates --apply                       # US tiers +$0.40
node scripts/store-setup/apply.mjs --only=policies --overwrite-policies --apply            # shipping policy text
node scripts/store-setup/cart-test.mjs                                                     # expect: US 3 shirts ships free, US 2 shirts and CA never do, 4 shirts = 25% off
```

Not done / not verifiable from here: the Shopify-side run above (no Shopify
credentials in the build environment), tax/VAT, chargebacks, and whether
Printify Premium (up to ~20% off product cost) is on — if it is, the costs above
may already include it. Optional extra margin: +$2 on 2XL and +$3 on 3XL
(Printify charges $1.85 / $3.06 more for them); not needed for the floor.

## Store status 2026-11-24 (store-setup session) — read this first

The live store is **x1ugph-ad.myshopify.com** (USD, business in Canada). It was empty;
it now holds all 393 designs, every one linked to Printify by SKU (orders route
to Printify for printing), on the right shelves, published to the Hydrogen
storefront, Online Store and Shop. Markets, collections, menus, policies, Stack
& Save and free shipping are live. Re-check any time with
`node scripts/store-setup/audit.mjs` and `node scripts/store-setup/cart-test.mjs`.

**RESOLVED 2026-11-27 — "sold out" outside Canada.** Root cause: on this store a
secondary market can only fulfil from locations inside its own region, and
both locations (Shop, and Printify's fulfilment location) are registered in
Canada. The separate "United States" and "International" markets therefore
made every product show as sold out (MERCHANDISE_OUT_OF_STOCK) to anyone
outside Canada. Fix: those countries were moved into the primary market and
the two secondary markets set to Draft. US, Canada and EU checkout verified
with real carts (prices, Stack & Save, free shipping, rates). **Do not
re-activate the draft markets or create new ones** — `apply.mjs`'s markets
step now only adds countries to the primary market and warns if a secondary
market is active.

The production storefront is public as of 2026-11-27.

**Launch readiness check (2026-11-27).** Verified via the API and real carts:
235/235 countries can buy, every one at US$42.00 (USD is the only enabled
currency); real carts with delivery in 24 countries across six continents
all return a USD shipping rate matching the published table; the live site
adds to cart and reaches Shopify checkout (Shop Pay, PayPal, Google Pay)
in USD; Stack & Save and US/CA free shipping apply; all 393 products are
linked to Printify. Primary market renamed "Worldwide".

Still to do in admin:
- **Untick the pre-checked marketing box at checkout.** Settings → Checkout →
  Marketing options → turn off "Preselect the sign-up option". A pre-ticked
  box isn't valid consent under CASL (Canada) or GDPR (EU).
- **Payouts are in CAD.** Shopify Payments converts each USD sale to CAD
  (~1.5–2%). To avoid that, add a USD bank account under Settings → Payments
  → Shopify Payments → Payouts, if your bank offers one.
- **Taxes:** turn on collection only where you're registered (Settings →
  Taxes and duties); confirm GST/HST and US states with an accountant.
- **Printify order approval:** confirm automatic or manual in Printify.

**Shipping profile (2026-11-27).** All 4,770 shirt variants are in a custom
delivery profile, "Printify — All" (location: Printify), that Printify's sync
can't overwrite. Same zones and rates as Printify's profile, extended past its
12-shirt limit to ~30 shirts, with "Printed to order (up to 10 days), then
N business days in transit" at checkout. This also fixed rest-of-world
checkout (UK, NZ, Japan…), which Printify's own profile blocked. Verified with
real carts in US/CA/DE/AU/GB/NZ/JP at 1, 2, 15 and 25 shirts. **After
publishing new designs from Printify, run
`node scripts/store-setup/shipping-profile.mjs --apply`** so they move into the
custom profile too. Undo: `--revert --apply`. Backup of the original profiles:
`scripts/store-setup/backups/delivery-profiles-*.json` (gitignored, local).

Also:
- **Gift cards are switched off in Shopify.** Creating the gift card product
  ($25/$50/$100, copy ready in the session notes) is refused until you turn
  gift cards on: Settings → Gift cards. The shelves already exclude gift
  cards (Best Sellers/New Arrivals rules), so it's safe to switch on.
- **Social handles** — send them and they go into the footer and the
  OnlineStore schema (`sameAs`).
- Newsletter signups now create subscribed customers (verified on this store).

## Trust / social proof
- **Customer reviews, star ratings, review counts** — removed all invented ones
  (was "4.9/5 from 12,000+ idiots", named quotes, per-product counts). Replaced
  with honest trust content (guarantees, materials, returns). To add real
  reviews later: wire a reviews app (Judge.me / Okendo / Shopify Product Reviews)
  and I'll render real data + Product `aggregateRating` schema.
- **Press mentions / "as seen in"** — none added (none are real).
- **Social links point at platforms, not profiles.** The footer's IG / TikTok / X
  icons link to `instagram.com`, `tiktok.com` and `x.com` — the sites, not the
  brand's accounts — so they read as broken to anyone who clicks. Give me the
  real handles and they get wired up, and the homepage `Organization` schema
  gets its `sameAs` back (deliberately omitted for now rather than telling
  Google that the platform homepages are this brand's accounts).

## Commerce facts
- **THERE IS NO FREE SHIPPING. RESOLVED 2026-07-30 — the site was lying.**
  Checked against the Admin API (`GET /admin/api/2026-04/shipping_zones.json`):
  **32 zones, 372 rates, zero price-based (threshold) rates, zero $0.00 rates.**
  Every zone is weight-based flat rate. The storefront had been promising "free
  shipping on orders over $50" in the announcement bar on every page, the
  marquee, the footer, the cart progress meter, the PDP, the FAQ and the Pair
  Programme — and the checkout charged for shipping every time. Someone adding
  a second shirt to "unlock free shipping" got billed for it at the till.
  All of it is now suppressed behind `FREE_SHIPPING_LIVE` in
  `app/data/commerce.ts`. Real US rates, for reference:
  1 shirt **$4.75**, 2 shirts **$7.15**, 3 shirts **$9.55** (Canada $9.39 /
  $13.78, EU ~$13.49 / $17.49, rest of world $10 / $14).
  **If you want free shipping to be true**, add a price-based $0.00 rate with a
  minimum order price per zone in Settings → Shipping and delivery, then flip
  `FREE_SHIPPING_LIVE` to `true` — every claim comes back at once. Note that at
  $42 a shirt with $7.15 US shipping, a $50 threshold means you'd absorb $7.15
  on most two-shirt orders.

- **Stack & Save discount** — the cart meter is UI only. Create the matching
  **Shopify automatic discount** (2+=10%, 3=20%, 4+=30%) in admin or it won't
  apply at checkout.
- **Shipping times / low stock** — I only show these if driven by real Storefront
  data. No fabricated "ships in 3–5 days / only 2 left" unless your fulfillment
  data confirms it. Confirm real fulfillment windows to hard-code copy.

## Store configuration
- **PRICES ARE USD $42.00, NOT $25.** The catalogue is 391 products, all one
  price, options Color (Black / Natural, Gold on 12) and Size S–3XL. Every
  hardcoded "$25 flat" and "free US shipping over $100" claim has been removed;
  prices now render from the API only. If you intended a $25/$27/$29 ladder,
  that has to change in admin — the storefront reports what the store says.
  (Verified 2026-07-28: shop currency is USD and the only presentment currency
  is USD, so the earlier "CAD" note here was wrong.)
- (Free shipping is covered under **Commerce facts** above — one entry, not two.)
- **The ten smart collections are still unpublished to the Hydrogen channel.**
  The storefront works anyway: every shelf falls back to a product tag query
  (`app/lib/shelfQuery.ts`). Publishing them switches each shelf to
  merchandiser order and turns the size/colourway facets back on, with no code
  change. Note the Terms & Conditions tag is `terms-and-conditions` while its
  handle is `terms-conditions`.
- **No gift cards exist**, so no gift card page was built and nothing links to
  one. Add gift card products and it can be added in an afternoon.
- **Stack & Save is OFF sitewide as of 2026-07-27, and this is the single
  highest-value thing you can fix.** Cart tests proved no discount applies at
  any quantity (2 shirts = $84.00, 4 = $168.00, no allocations, no working
  code), so every claim is suppressed behind `STACK_DISCOUNT_LIVE` in
  `app/data/commerce.ts`. Create the automatic discount in admin (Discounts →
  Automatic → 2+ = 10%, 3 = 20%, 4+ = 30%), re-run the cart test documented in
  that file, then flip the flag — the whole merchandising layer switches back
  on at once. See IMPROVEMENTS.md cycle 1.
- **`help@schmucks.example` is still a placeholder.** The contact ticket, FAQ
  and returns page all compose real `mailto:` links to it — they'll work the
  moment it's a real inbox. Change it in `app/data/commerce.ts` (one constant).
- **BLOCKER — publish the collections and products to the Hydrogen sales
  channel.** As of 2026-07-26 the Storefront API returns **0 products and none
  of the ten smart collections** for this storefront token; only the default
  `frontpage` collection is visible. Everything is wired and will populate the
  moment the collections + products are published to the Hydrogen/headless
  channel in admin (Products → … → Manage sales channels). Until then every
  shelf renders its restocking state.
- **`PUBLIC_CHECKOUT_DOMAIN` is not set** on the storefront environment, which
  made `Analytics.Provider` log a console error. The code now falls back to
  `PUBLIC_STORE_DOMAIN`; set the real value if checkout runs on its own domain.
- **`content/pairs.json`** — the pipeline's pairing map isn't reachable from
  this repo, so the mapping lives at `app/data/pairs.ts` in the identical
  shape (`{handle: [handle, ...]}`) and is currently empty. Drop the real pairs
  in and "Complete the Pair" switches from shelf-fallback to explicit pairs.
- **Shop policies must be written in admin** (Settings → Policies): shipping,
  refund, privacy, terms. The footer links Shipping/Returns directly, and
  `/policies` lists whatever exists. Until a policy is published, that URL
  returns 404 with an honest "not published yet, ask us" page rather than
  invented terms — but real customers need the real text.
- **Blogs** — `/blogs` (Shopify blogs, linked in the footer as "News") is empty
  until a blog is created in admin. The Journal is separate and always populated.

## Content / assets
- **Real brand SVGs** — Mel, arched wordmark, badge are placeholders. Provide the
  finals (from "Schmucks Brand Identity System.pdf") to swap in.
- **Product photography** — grids/PDP/lookbook use Storefront product images.
  Editorial/lookbook art direction wants real lifestyle photography; placeholders
  are clearly-labeled brand illustrations, not fake photos.
- **Size & fit measurements** — the size guide uses standard unisex tee
  measurements as a sensible default. Replace with your Printify blank's actual
  spec sheet (measurements per size) before relying on it.
- **Materials / GSM** — Materials page uses typical print-on-demand blank specs
  (e.g. ~180 gsm ringspun cotton). Confirm your actual Printify blank(s) and I'll
  correct the numbers.
- **Journal articles** — 3 seeded editorial pieces in brand voice. Review/approve
  copy; swap in real photography.
- **Contact email / socials** — `help@schmucks.example` etc. are placeholders.
  Provide real addresses and social handles/URLs.
