import {Money, useOptimisticCart} from '@shopify/hydrogen';
import {Link} from 'react-router';
import type {CartApiQueryFragment} from 'storefrontapi.generated';
import {useAside} from '~/components/Aside';
import {CartLineItem, type CartLine} from '~/components/CartLineItem';
import {CartUpsell} from '~/components/CartUpsell';
import {CartSummary} from './CartSummary';
import {track} from '~/lib/analytics';

export type CartLayout = 'page' | 'aside';

export type CartMainProps = {
  cart: CartApiQueryFragment | null;
  layout: CartLayout;
};

export type LineItemChildrenMap = {[parentId: string]: CartLine[]};
/** Returns a map of all line items and their children. */
function getLineItemChildrenMap(lines: CartLine[]): LineItemChildrenMap {
  const children: LineItemChildrenMap = {};
  for (const line of lines) {
    if ('parentRelationship' in line && line.parentRelationship?.parent) {
      const parentId = line.parentRelationship.parent.id;
      if (!children[parentId]) children[parentId] = [];
      children[parentId].push(line);
    }
    if ('lineComponents' in line) {
      const lineChildren = getLineItemChildrenMap(line.lineComponents);
      for (const [parentId, childIds] of Object.entries(lineChildren)) {
        if (!children[parentId]) children[parentId] = [];
        children[parentId].push(...childIds);
      }
    }
  }
  return children;
}
/**
 * The main cart component that displays the cart items and summary.
 * It is used by both the /cart route and the cart aside dialog.
 */
export function CartMain({layout, cart: originalCart}: CartMainProps) {
  // The useOptimisticCart hook applies pending actions to the cart
  // so the user immediately sees feedback when they modify the cart.
  const cart = useOptimisticCart(originalCart);

  const linesCount = Boolean(cart?.lines?.nodes?.length || 0);
  const withDiscount =
    cart &&
    Boolean(cart?.discountCodes?.filter((code) => code.applicable)?.length);
  const className = `cart-main ${withDiscount ? 'with-discount' : ''}`;
  const cartHasItems = cart?.totalQuantity ? cart.totalQuantity > 0 : false;
  const childrenMap = getLineItemChildrenMap(cart?.lines?.nodes ?? []);

  return (
    <section
      className={className}
      aria-label={layout === 'page' ? 'Cart page' : 'Cart drawer'}
    >
      <CartEmpty hidden={linesCount} layout={layout} />
      <div className="cart-details">
        <p id="cart-lines" className="sr-only">
          Line items
        </p>
        <div>
          <ul aria-labelledby="cart-lines">
            {(cart?.lines?.nodes ?? []).map((line) => {
              // we do not render non-parent lines at the root of the cart
              if (
                'parentRelationship' in line &&
                line.parentRelationship?.parent
              ) {
                return null;
              }
              return (
                <CartLineItem
                  key={line.id}
                  line={line}
                  layout={layout}
                  childrenMap={childrenMap}
                />
              );
            })}
          </ul>
        </div>
        {cartHasItems && layout === 'aside' && (
          <CartUpsell totalQuantity={cart?.totalQuantity ?? 0} />
        )}
        {cartHasItems && <CartSummary cart={cart} layout={layout} />}
      </div>
      {/* Drawer only: the checkout button pinned to the bottom of the drawer.
          It's a direct child of the section (which spans all the content), so
          position: sticky can hold it on screen at any scroll position. The
          summary's own button is hidden in the drawer, so there's only one. */}
      {cartHasItems && layout === 'aside' && cart?.checkoutUrl ? (
        <div className="sx-drawer-checkout">
          <a
            className="sx-checkout"
            href={cart.checkoutUrl}
            target="_self"
            onClick={() => track('begin_checkout')}
          >
            <p>
              Commit to the Bit
              {cart.cost?.totalAmount ? (
                <>
                  {' — '}
                  <Money data={cart.cost.totalAmount} />
                </>
              ) : null}{' '}
              &rarr;
            </p>
          </a>
        </div>
      ) : null}
    </section>
  );
}

function CartEmpty({
  hidden = false,
}: {
  hidden: boolean;
  layout?: CartMainProps['layout'];
}) {
  const {close} = useAside();
  return (
    <div hidden={hidden} className="sx-cart-empty">
      <div className="sx-cart-empty__title sx-display">No regrets yet.</div>
      <p className="sx-cart-empty__note">
        Your cart is empty and your reputation is intact. Let&rsquo;s fix that.
      </p>
      <Link
        className="sx-btn"
        to="/collections/all"
        onClick={close}
        prefetch="viewport"
      >
        Start making mistakes →
      </Link>
    </div>
  );
}
