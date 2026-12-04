import {Form, Link, useFetcher, useLocation, useNavigate} from 'react-router';
import {Image, Money} from '@shopify/hydrogen';
import {useCallback, useEffect, useId, useRef, useState} from 'react';
import type {PredictiveSearchReturn} from '~/lib/search';
import {urlWithTrackingParams} from '~/lib/search';
import {splitTitle} from '~/lib/productCopy';

/**
 * The search bar. It sits under the header on every page (and is the first
 * thing on the homepage), so a shopper who already has a shirt in mind can type
 * a word of it and go straight there.
 *
 * - Works without JavaScript: it is a real GET form to /search.
 * - With JavaScript it shows live results under the bar (Shopify's predictive
 *   search, which forgives typos and partial words: "boyfrend", "gir").
 * - Keyboard: "/" focuses it from anywhere, arrows move through the results,
 *   Enter opens the highlighted shirt (or the full results), Esc closes.
 *
 * POPULAR_SEARCHES are words that were checked against the live catalogue on
 * 2026-12-04 and each return at least four shirts. Re-check them if the
 * catalogue changes a lot — a suggestion chip that finds nothing is worse than
 * no chip.
 */
export const POPULAR_SEARCHES = [
  'Girlfriend',
  'Boyfriend',
  'Mom',
  'Beer',
  'Therapy',
  'Gym',
  'Taxes',
  'Nuclear',
] as const;

export const SEARCH_INPUT_ID = 'sx-search-input';
const LIMIT = 6;
const DEBOUNCE_MS = 180;

export function SearchBar({variant = 'band'}: {variant?: 'band' | 'hero'}) {
  const fetcher = useFetcher<PredictiveSearchReturn>();
  const navigate = useNavigate();
  const location = useLocation();
  const listId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const term = value.trim();
  // Only trust results that belong to what is in the box now; a slow response
  // for an earlier keystroke must never be shown under a newer one.
  const fresh = fetcher.data && fetcher.data.term === term ? fetcher.data : null;
  const products = fresh?.result.items.products ?? [];
  const searching = term.length > 0 && !fresh;

  const runSearch = useCallback(
    (q: string) => {
      if (timer.current) clearTimeout(timer.current);
      if (!q) return;
      timer.current = setTimeout(() => {
        void fetcher.submit(
          {q, limit: LIMIT, predictive: true},
          {method: 'GET', action: '/search'},
        );
      }, DEBOUNCE_MS);
    },
    [fetcher],
  );

  // Close and clear when the shopper navigates anywhere.
  useEffect(() => {
    setOpen(false);
    setActive(-1);
  }, [location.pathname, location.search]);

  // "/" jumps to the bar from anywhere that isn't a text field.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) return;
      e.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // The header's search button, and anything else, can ask the bar to focus.
  useEffect(() => {
    function onFocusRequest() {
      inputRef.current?.focus();
      inputRef.current?.select();
      rootRef.current?.scrollIntoView({block: 'center', behavior: 'smooth'});
    }
    window.addEventListener('sx:focus-search', onFocusRequest);
    return () => window.removeEventListener('sx:focus-search', onFocusRequest);
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function onChange(next: string) {
    setValue(next);
    setActive(-1);
    setOpen(true);
    runSearch(next.trim());
  }

  function productUrl(index: number) {
    const p = products[index];
    return urlWithTrackingParams({
      baseUrl: `/products/${p.handle}`,
      trackingParams: p.trackingParameters,
      term,
    });
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        setOpen(false);
        setActive(-1);
      } else {
        inputRef.current?.blur();
      }
      return;
    }
    if (!products.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      // products.length is the "see all results" row.
      setActive((a) => (a >= products.length ? 0 : a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a <= 0 ? products.length : a - 1));
    } else if (e.key === 'Enter' && active >= 0 && active < products.length) {
      e.preventDefault();
      void navigate(productUrl(active));
    }
  }

  function clear() {
    setValue('');
    setActive(-1);
    setOpen(false);
    inputRef.current?.focus();
  }

  function onBlur(e: React.FocusEvent<HTMLDivElement>) {
    if (!rootRef.current?.contains(e.relatedTarget as Node | null)) {
      setOpen(false);
      setActive(-1);
    }
  }

  const showPanel = open;
  const activeId = active >= 0 ? `${listId}-opt-${active}` : undefined;
  const allResultsHref = `/search?q=${encodeURIComponent(term)}`;

  return (
    <div
      className={`sx-searchbar sx-searchbar--${variant}`}
      ref={rootRef}
      onBlur={onBlur}
    >
      <Form
        action="/search"
        method="get"
        role="search"
        className="sx-searchbar__form"
        onSubmit={() => setOpen(false)}
      >
        <label htmlFor={SEARCH_INPUT_ID} className="sx-searchbar__label">
          Search every shirt
        </label>
        <div className="sx-searchbar__field">
          <svg
            className="sx-searchbar__glyph"
            viewBox="0 0 24 24"
            width="24"
            height="24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="square"
            aria-hidden="true"
            focusable="false"
          >
            <circle cx="10" cy="10" r="6.5" />
            <path d="M15 15l6 6" />
          </svg>
          <input
            id={SEARCH_INPUT_ID}
            ref={inputRef}
            name="q"
            type="search"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder={
              variant === 'hero'
                ? 'Type a joke, a name, a half-remembered word…'
                : 'Search shirts — try “girlfriend”'
            }
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="search"
            role="combobox"
            aria-expanded={showPanel && term.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeId}
          />
          {value ? (
            <button
              type="button"
              className="sx-searchbar__clear"
              aria-label="Clear search"
              onClick={clear}
            >
              ×
            </button>
          ) : (
            <kbd className="sx-searchbar__kbd" aria-hidden="true">
              /
            </kbd>
          )}
        </div>
        <button type="submit" className="sx-searchbar__go">
          Search
        </button>
      </Form>

      {showPanel ? (
        <div className="sx-searchbar__panel" id={listId} role="listbox" aria-label="Search suggestions">
          {term.length === 0 ? (
            <div className="sx-searchbar__popular">
              <p className="sx-searchbar__eyebrow">Popular right now</p>
              <ul>
                {POPULAR_SEARCHES.map((word) => (
                  <li key={word}>
                    <Link
                      to={`/search?q=${encodeURIComponent(word)}`}
                      className="sx-searchbar__chip"
                      prefetch="intent"
                    >
                      {word}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : searching ? (
            <p className="sx-searchbar__status" role="status">
              Looking…
            </p>
          ) : products.length === 0 ? (
            <div className="sx-searchbar__none" role="status">
              <p>
                No shirt matches <q>{term}</q>.
              </p>
              <p className="sx-searchbar__hint">
                Try fewer words, or one word from the joke.{' '}
                <Link to="/tees">Browse every shirt →</Link>
              </p>
            </div>
          ) : (
            <>
              <p className="sx-visually-hidden" role="status">
                {products.length} shirts found
              </p>
              <ul className="sx-searchbar__results">
                {products.map((product, i) => {
                  const variantNode = product.selectedOrFirstAvailableVariant;
                  const image = variantNode?.image;
                  const price = variantNode?.price;
                  const {displayTitle} = splitTitle(product.title);
                  return (
                    <li
                      key={product.id}
                      id={`${listId}-opt-${i}`}
                      role="option"
                      aria-selected={active === i}
                      className={active === i ? 'is-active' : undefined}
                    >
                      <Link
                        to={productUrl(i)}
                        prefetch="intent"
                        className="sx-searchbar__result"
                        onMouseEnter={() => setActive(i)}
                      >
                        <span className="sx-searchbar__thumb">
                          {image ? (
                            <Image
                              alt={image.altText ?? ''}
                              src={image.url}
                              width={64}
                              height={64}
                              loading="lazy"
                            />
                          ) : null}
                        </span>
                        <span className="sx-searchbar__title">{displayTitle}</span>
                        <span className="sx-searchbar__price">
                          {price ? <Money data={price} /> : null}
                        </span>
                      </Link>
                    </li>
                  );
                })}
                <li
                  id={`${listId}-opt-${products.length}`}
                  role="option"
                  aria-selected={active === products.length}
                  className={active === products.length ? 'is-active' : undefined}
                >
                  <Link
                    to={allResultsHref}
                    prefetch="intent"
                    className="sx-searchbar__all"
                    onMouseEnter={() => setActive(products.length)}
                  >
                    See all results for “{term}” →
                  </Link>
                </li>
              </ul>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The strip under the header. On the homepage it is the big "got a shirt in
 * mind?" version; everywhere else it is a slimmer band. It stays off /search,
 * which has its own form for the term the shopper is already looking at.
 */
export function SearchBand() {
  const {pathname} = useLocation();
  if (pathname === '/search') return null;
  const home = pathname === '/';

  return (
    <section
      className={`sx-searchband ${home ? 'sx-searchband--home' : ''}`}
      aria-label="Search"
    >
      <div className="sx-wrap">
        {home ? (
          <>
            <p className="sx-eyebrow sx-searchband__eyebrow">Find your shirt</p>
            <h2 className="sx-searchband__title">
              GOT A SHIRT IN&nbsp;MIND?
            </h2>
          </>
        ) : null}
        <SearchBar variant={home ? 'hero' : 'band'} />
        {home ? (
          <ul className="sx-searchband__chips" aria-label="Popular searches">
            <li className="sx-searchband__chips-label">Or try:</li>
            {POPULAR_SEARCHES.map((word) => (
              <li key={word}>
                <Link
                  to={`/search?q=${encodeURIComponent(word)}`}
                  className="sx-searchbar__chip"
                  prefetch="intent"
                >
                  {word}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}

/** Ask the search bar to take focus (used by the header's Search button). */
export function focusSearch() {
  window.dispatchEvent(new Event('sx:focus-search'));
}
