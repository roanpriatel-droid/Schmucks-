import type {CartApiQueryFragment} from 'storefrontapi.generated';
import type {CartLayout} from '~/components/CartMain';
import {CartForm, Money, type OptimisticCart} from '@shopify/hydrogen';
import {useEffect, useId, useRef, useState} from 'react';
import {useFetcher} from 'react-router';
import {StackProgress} from '~/components/StackProgress';
import {track} from '~/lib/analytics';
import {
  FREE_SHIPPING_LIVE,
  FREE_SHIPPING_THRESHOLD,
  US_SHIPPING_FROM,
} from '~/data/commerce';
import {TrustRow} from '~/components/product/TrustRow';

// Real free-shipping threshold. Confirm this value (see NEEDS_INPUT.md).

type CartSummaryProps = {
  cart: OptimisticCart<CartApiQueryFragment | null>;
  layout: CartLayout;
};

export function CartSummary({cart, layout}: CartSummaryProps) {
  const className =
    layout === 'page' ? 'cart-summary-page' : 'cart-summary-aside';
  const summaryId = useId();
  const discountsHeadingId = useId();
  const discountCodeInputId = useId();
  const giftCardHeadingId = useId();
  const giftCardInputId = useId();

  const subtotal = Number(cart?.cost?.subtotalAmount?.amount ?? 0);
  const currency = cart?.cost?.subtotalAmount?.currencyCode ?? 'USD';
  // Automatic discounts (Stack & Save) live at cart level. totalAmount is the
  // post-discount figure — what free shipping is measured against at checkout.
  const discounts = (cart?.discountAllocations ?? []).filter(
    (d) => Number(d.discountedAmount?.amount ?? 0) > 0,
  );
  const afterDiscounts = Number(cart?.cost?.totalAmount?.amount ?? subtotal);

  return (
    <div aria-labelledby={summaryId} className={className}>
      <FreeShipProgress subtotal={afterDiscounts} currency={currency} />
      <StackProgress quantity={cart?.totalQuantity ?? 0} />
      <h4 id={summaryId}>The Damage</h4>
      <dl role="group" className="cart-subtotal">
        <dt>Subtotal</dt>
        <dd>
          {cart?.cost?.subtotalAmount?.amount ? (
            <Money data={cart?.cost?.subtotalAmount} />
          ) : (
            '-'
          )}
        </dd>
      </dl>
      {discounts.map((d) => (
        <dl
          role="group"
          className="cart-subtotal cart-discount-line"
          key={
            ('title' in d && d.title) || ('code' in d && d.code) || 'discount'
          }
        >
          <dt>
            {'title' in d && d.title
              ? d.title
              : 'code' in d && d.code
                ? `Code ${d.code}`
                : 'Discount'}
          </dt>
          <dd>
            −<Money data={d.discountedAmount} />
          </dd>
        </dl>
      ))}
      {discounts.length && cart?.cost?.totalAmount ? (
        <dl role="group" className="cart-subtotal cart-total-line">
          <dt>Total before shipping</dt>
          <dd>
            <Money data={cart.cost.totalAmount} />
          </dd>
        </dl>
      ) : null}
      <CartDiscounts
        discountCodes={cart?.discountCodes}
        discountsHeadingId={discountsHeadingId}
        discountCodeInputId={discountCodeInputId}
      />
      <CartGiftCard
        giftCardCodes={cart?.appliedGiftCards}
        giftCardHeadingId={giftCardHeadingId}
        giftCardInputId={giftCardInputId}
      />
      <CartCheckoutActions checkoutUrl={cart?.checkoutUrl} layout={layout} />
      <TrustRow />
    </div>
  );
}

function CartCheckoutActions({
  checkoutUrl,
  layout,
}: {
  checkoutUrl?: string;
  layout: CartLayout;
}) {
  if (!checkoutUrl) return null;

  return (
    <div>
      {/* In the drawer the button is pinned to the bottom by CartMain. */}
      {layout === 'page' && (
        <a
          className="sx-checkout"
          href={checkoutUrl}
          target="_self"
          onClick={() => track('begin_checkout')}
        >
          <p>Commit to the Bit &rarr;</p>
        </a>
      )}
      <ul className="sx-cart-trust">
        <li>↩ 30-day returns</li>
        <li>🔒 Secure checkout</li>
        <li>📦 Ships from the US</li>
      </ul>
    </div>
  );
}

function FreeShipProgress({
  subtotal,
  currency,
}: {
  subtotal: number;
  currency: string;
}) {
  if (subtotal <= 0) return null;
  // No free-shipping tier exists in any zone (see FREE_SHIPPING_LIVE), so a
  // progress bar counting down to one was walking the shopper toward a promise
  // the checkout breaks — at the exact moment they're deciding to pay. State
  // the real cheapest rate instead of animating toward a fiction.
  if (!FREE_SHIPPING_LIVE) {
    const from = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
    }).format(US_SHIPPING_FROM);
    return (
      <div className="sx-shipnote">
        <span className="sx-stars">★</span> Shipping calculated at checkout —
        from {from} in the US.
      </div>
    );
  }
  const remaining = Math.max(FREE_SHIPPING_THRESHOLD - subtotal, 0);
  const pct = Math.min((subtotal / FREE_SHIPPING_THRESHOLD) * 100, 100);
  const unlocked = remaining === 0;
  const fmt = (n: number) =>
    new Intl.NumberFormat('en-US', {style: 'currency', currency}).format(n);

  return (
    <div className="sx-stackbar" aria-live="polite">
      <div className="sx-stackbar__msg">
        <span className="sx-stars">★</span>
        {unlocked
          ? 'Free US shipping unlocked.'
          : `${fmt(remaining)} away from free US shipping`}
      </div>
      <div className="sx-stackbar__track">
        <div
          className={`sx-stackbar__fill ${unlocked ? 'sx-stackbar__fill--max' : ''}`}
          style={{width: `${pct}%`}}
        />
      </div>
    </div>
  );
}

function CartDiscounts({
  discountCodes,
  discountsHeadingId,
  discountCodeInputId,
}: {
  discountCodes?: CartApiQueryFragment['discountCodes'];
  discountsHeadingId: string;
  discountCodeInputId: string;
}) {
  const codes: string[] =
    discountCodes
      ?.filter((discount) => discount.applicable)
      ?.map(({code}) => code) || [];

  return (
    <section aria-label="Discounts">
      {/* Have existing discount, display it with a remove option */}
      <dl hidden={!codes.length}>
        <div>
          <dt id={discountsHeadingId}>Discounts</dt>
          <UpdateDiscountForm>
            <div
              className="cart-discount"
              role="group"
              aria-labelledby={discountsHeadingId}
            >
              <code>{codes?.join(', ')}</code>
              &nbsp;
              <button type="submit" aria-label="Remove discount">
                Remove
              </button>
            </div>
          </UpdateDiscountForm>
        </div>
      </dl>

      {/* Show an input to apply a discount */}
      <UpdateDiscountForm discountCodes={codes}>
        <div>
          <label htmlFor={discountCodeInputId} className="sr-only">
            Discount code
          </label>
          <input
            id={discountCodeInputId}
            type="text"
            name="discountCode"
            placeholder="Discount code"
          />
          &nbsp;
          <button type="submit" aria-label="Apply discount code">
            Apply
          </button>
        </div>
      </UpdateDiscountForm>
    </section>
  );
}

function UpdateDiscountForm({
  discountCodes,
  children,
}: {
  discountCodes?: string[];
  children: React.ReactNode;
}) {
  return (
    <CartForm
      route="/cart"
      action={CartForm.ACTIONS.DiscountCodesUpdate}
      inputs={{
        discountCodes: discountCodes || [],
      }}
    >
      {children}
    </CartForm>
  );
}

function CartGiftCard({
  giftCardCodes,
  giftCardHeadingId,
  giftCardInputId,
}: {
  giftCardCodes: CartApiQueryFragment['appliedGiftCards'] | undefined;
  giftCardHeadingId: string;
  giftCardInputId: string;
}) {
  const giftCardCodeInput = useRef<HTMLInputElement>(null);
  const removeButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const previousCardIdsRef = useRef<string[]>([]);
  const giftCardAddFetcher = useFetcher({key: 'gift-card-add'});
  const [removedCardIndex, setRemovedCardIndex] = useState<number | null>(null);

  useEffect(() => {
    if (giftCardAddFetcher.data) {
      if (giftCardCodeInput.current !== null) {
        giftCardCodeInput.current.value = '';
      }
    }
  }, [giftCardAddFetcher.data]);

  useEffect(() => {
    const currentCardIds = giftCardCodes?.map((card) => card.id) || [];

    if (removedCardIndex !== null && giftCardCodes) {
      const focusTargetIndex = Math.min(
        removedCardIndex,
        giftCardCodes.length - 1,
      );
      const focusTargetCard = giftCardCodes[focusTargetIndex];
      const focusButton = focusTargetCard
        ? removeButtonRefs.current.get(focusTargetCard.id)
        : null;

      if (focusButton) {
        focusButton.focus();
      } else if (giftCardCodeInput.current) {
        giftCardCodeInput.current.focus();
      }

      setRemovedCardIndex(null);
    }

    previousCardIdsRef.current = currentCardIds;
  }, [giftCardCodes, removedCardIndex]);

  const handleRemoveClick = (cardId: string) => {
    const index = previousCardIdsRef.current.indexOf(cardId);
    if (index !== -1) {
      setRemovedCardIndex(index);
    }
  };

  return (
    <section aria-label="Gift cards">
      {giftCardCodes && giftCardCodes.length > 0 && (
        <dl>
          <dt id={giftCardHeadingId}>Applied Gift Card(s)</dt>
          {giftCardCodes.map((giftCard) => (
            <dd key={giftCard.id} className="cart-discount">
              <RemoveGiftCardForm
                giftCardId={giftCard.id}
                lastCharacters={giftCard.lastCharacters}
                onRemoveClick={() => handleRemoveClick(giftCard.id)}
                buttonRef={(el: HTMLButtonElement | null) => {
                  if (el) {
                    removeButtonRefs.current.set(giftCard.id, el);
                  } else {
                    removeButtonRefs.current.delete(giftCard.id);
                  }
                }}
              >
                <code>***{giftCard.lastCharacters}</code>
                &nbsp;
                <Money data={giftCard.amountUsed} />
              </RemoveGiftCardForm>
            </dd>
          ))}
        </dl>
      )}

      <AddGiftCardForm fetcherKey="gift-card-add">
        <div>
          <label htmlFor={giftCardInputId} className="sr-only">
            Gift card code
          </label>
          <input
            id={giftCardInputId}
            type="text"
            name="giftCardCode"
            placeholder="Gift card code"
            ref={giftCardCodeInput}
          />
          &nbsp;
          <button
            type="submit"
            disabled={giftCardAddFetcher.state !== 'idle'}
            aria-label="Apply gift card code"
          >
            Apply
          </button>
        </div>
      </AddGiftCardForm>
    </section>
  );
}

function AddGiftCardForm({
  fetcherKey,
  children,
}: {
  fetcherKey?: string;
  children: React.ReactNode;
}) {
  return (
    <CartForm
      fetcherKey={fetcherKey}
      route="/cart"
      action={CartForm.ACTIONS.GiftCardCodesAdd}
    >
      {children}
    </CartForm>
  );
}

function RemoveGiftCardForm({
  giftCardId,
  lastCharacters,
  children,
  onRemoveClick,
  buttonRef,
}: {
  giftCardId: string;
  lastCharacters: string;
  children: React.ReactNode;
  onRemoveClick?: () => void;
  buttonRef?: (el: HTMLButtonElement | null) => void;
}) {
  return (
    <CartForm
      route="/cart"
      action={CartForm.ACTIONS.GiftCardCodesRemove}
      inputs={{
        giftCardCodes: [giftCardId],
      }}
    >
      {children}
      &nbsp;
      <button
        type="submit"
        aria-label={`Remove gift card ending in ${lastCharacters}`}
        onClick={onRemoveClick}
        ref={buttonRef}
      >
        Remove
      </button>
    </CartForm>
  );
}
