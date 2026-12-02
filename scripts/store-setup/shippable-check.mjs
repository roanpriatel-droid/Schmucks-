#!/usr/bin/env node
/**
 * READ-ONLY guard: every country the store sells to must be one Printify can
 * actually ship to. For each country in an ACTIVE market it asks Printify's
 * shipping calculator for a rate on a real product; a country with no rate
 * (404) means Printify cannot fulfil an order there, so a shopper could pay
 * and we would have to refund.
 *
 *   node scripts/store-setup/shippable-check.mjs
 *
 * Exit 1 if any sold-to country can't be shipped to. Fix: add the code to
 * EXCLUDED_COUNTRIES in config.mjs, then run
 * `node scripts/store-setup/apply.mjs --only=markets --apply`.
 * Run it after any market change, and whenever Printify's coverage may have moved.
 *
 * Needs the Shopify credentials and PRINTIFY_TOKEN (see .env.example).
 */
import {gql, printify, printifyProducts, log} from './lib.mjs';
import {PRINTIFY_SHOP_ID, EXCLUDED_COUNTRIES} from './config.mjs';

const {markets} = await gql(`#graphql
  query ShippableMarkets {
    markets(first: 50) {
      nodes {
        name status
        conditions { regionsCondition { regions(first: 250) { nodes { ... on MarketRegionCountry { code } } } } }
      }
    }
  }`);
const sold = [
  ...new Set(
    markets.nodes
      .filter((m) => m.status === 'ACTIVE')
      .flatMap((m) => m.conditions?.regionsCondition?.regions.nodes.map((r) => r.code) ?? []),
  ),
].sort();

const [product] = (await printifyProducts(PRINTIFY_SHOP_ID)).slice(0, 1);
const variant = product.variants.find((v) => v.is_enabled);
log(`Checking ${sold.length} sold-to countries against Printify's shipping calculator…`);

async function quote(country) {
  try {
    const r = await printify(`/shops/${PRINTIFY_SHOP_ID}/orders/shipping.json`, {
      method: 'POST',
      body: {
        line_items: [{product_id: product.id, variant_id: variant.id, quantity: 1}],
        address_to: {first_name: 'A', last_name: 'B', country, region: '', address1: '1 Main St', city: 'Capital', zip: '10000'},
      },
    });
    return {country, rate: r.standard};
  } catch (e) {
    return {country, error: String(e.message).slice(0, 80)};
  }
}

const results = [];
for (let i = 0; i < sold.length; i += 6) {
  results.push(...(await Promise.all(sold.slice(i, i + 6).map(quote))));
}

const unshippable = results.filter((r) => r.rate == null);
const excludedButSold = sold.filter((c) => EXCLUDED_COUNTRIES[c]);
if (excludedButSold.length) log(`✗ Excluded countries still in a market: ${excludedButSold.join(', ')}`);
for (const r of unshippable) log(`✗ ${r.country}: Printify has no rate (${r.error ?? 'no standard rate'})`);
if (unshippable.length || excludedButSold.length) {
  log('\nAdd the codes above to EXCLUDED_COUNTRIES in config.mjs, then run apply.mjs --only=markets --apply.');
  process.exit(1);
}
log(`✓ Printify quotes a rate for all ${sold.length} countries we sell to.`);
