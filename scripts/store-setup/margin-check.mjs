#!/usr/bin/env node
/**
 * Margin-floor guard. Fails (exit 1) if ANY order the store can take nets less
 * than MIN_NET_MARGIN, in any shipping region, at any basket size.
 *
 *   node scripts/store-setup/margin-check.mjs
 *   node scripts/store-setup/margin-check.mjs --live-costs   # refresh unit costs from Printify first
 *
 * Offline by default: no network, no credentials. It reads the discount ladder
 * and free-shipping rules from config.mjs (the same ones apply.mjs writes to
 * Shopify), so editing either file and re-running this tells you straight away
 * whether the change still holds the floor.
 *
 * Definition. net = cash collected (merchandise after discounts + any shipping
 * the customer paid) − Printify production cost − the shipping Printify bills
 * us − payment fees. margin = net / cash collected.
 *
 * Pessimistic on purpose: every shirt in the basket is costed as the most
 * expensive size (3XL), and the shipping Printify bills us is its quoted rate.
 * Not modelled: sales tax / VAT, chargebacks, refunds, Printify reprints.
 *
 * Costs and rates last verified against the Printify API on 2026-11-30.
 */
import {STACK_TIERS, FREE_SHIPPING} from './config.mjs';
import {ARGS, env} from './lib.mjs';

export const MIN_NET_MARGIN = 0.35;
const PRICE = 42.0;
/** Printify production cost per shirt, USD, by size (blueprint 6 / provider 29). */
const COST = {'S–XL': 10.85, '2XL': 12.7, '3XL': 13.91};
/** What Printify bills us for shipping: first shirt + each extra. */
const PRINTIFY_SHIPPING = {
  US: [5.35, 2.4],
  CA: [9.69, 4.39],
  EU: [13.49, 4.0],
  AU: [12.99, 4.99],
  'Rest of world': [10.39, 4.0],
};
/** Card fee 2.9% + 0.30, plus ~1.75% for the USD→CAD payout conversion. */
const FEE_PCT = 0.029 + 0.0175;
const FEE_FLAT = 0.3;
const MAX_BASKET = 30;

if (ARGS.has('--live-costs')) {
  const token = env('PRINTIFY_TOKEN');
  const shop = env('PRINTIFY_SHOP_ID', {required: false}) ?? '28354424';
  const res = await fetch(`https://api.printify.com/v1/shops/${shop}/products.json?limit=1`, {
    headers: {Authorization: `Bearer ${token}`, 'User-Agent': 'curl/8.5'},
  });
  if (!res.ok) throw new Error(`Printify ${res.status}`);
  const {data} = await res.json();
  const costs = {};
  for (const v of data[0].variants.filter((x) => x.is_enabled)) {
    const size = v.title.split('/').pop().trim();
    costs[size] = v.cost / 100;
  }
  const worst = Math.max(...Object.values(costs));
  console.log(`Live Printify costs: ${JSON.stringify(costs)} — worst ${worst.toFixed(2)}`);
  COST['3XL'] = Math.max(COST['3XL'], worst);
}

const worstUnit = Math.max(...Object.values(COST));
const discountFor = (n) => STACK_TIERS.filter((t) => n >= t.quantity).at(-1)?.percent ?? 0;

function order(n, region, unitCost) {
  const subtotal = n * PRICE * (1 - discountFor(n) / 100);
  const [first, extra] = PRINTIFY_SHIPPING[region];
  const billed = first + (n - 1) * extra;
  const free = FREE_SHIPPING.some((r) => r.country === region && subtotal >= r.min);
  const collected = subtotal + (free ? 0 : billed);
  const net = collected - n * unitCost - billed - (collected * FEE_PCT + FEE_FLAT);
  return {net, margin: net / collected, collected};
}

let worst = {margin: Infinity};
const rows = [];
for (const region of Object.keys(PRINTIFY_SHIPPING)) {
  for (let n = 1; n <= MAX_BASKET; n++) {
    const o = order(n, region, worstUnit);
    if (o.margin < worst.margin) worst = {...o, region, n};
    if ([1, 2, 3, 4, 6, 12].includes(n)) rows.push({region, n, ...o});
  }
}

console.log(`Floor ${(MIN_NET_MARGIN * 100).toFixed(0)}% · every shirt costed at ${worstUnit.toFixed(2)} (3XL) · price ${PRICE.toFixed(2)}`);
console.log(`Stack & Save: ${STACK_TIERS.map((t) => `${t.quantity}+ ${t.percent}%`).join(', ')} · free shipping: ${FREE_SHIPPING.map((r) => `${r.country} ≥ ${r.min}`).join(', ') || 'none'}\n`);
console.log('region          qty  collected      net  margin');
for (const r of rows) {
  console.log(
    `${r.region.padEnd(14)} ${String(r.n).padStart(4)}  ${r.collected.toFixed(2).padStart(9)} ${r.net.toFixed(2).padStart(8)}  ${(r.margin * 100).toFixed(1).padStart(5)}%`,
  );
}
console.log(
  `\nWorst order anywhere: ${worst.region}, ${worst.n} shirts → net ${worst.net.toFixed(2)} (${(worst.margin * 100).toFixed(1)}%)`,
);
if (worst.margin < MIN_NET_MARGIN) {
  console.error(`✗ Below the ${(MIN_NET_MARGIN * 100).toFixed(0)}% floor. Tighten the discount ladder or free-shipping rules.`);
  process.exit(1);
}
console.log(`✓ Every order holds the ${(MIN_NET_MARGIN * 100).toFixed(0)}% floor.`);
