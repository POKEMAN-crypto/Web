import { conditionLabel, variantLabel, type Condition, type Variant } from "@/lib/binders/model";
import { cardmarketUrl, formatEuro, guideDay, versionPrice, type CardPrice } from "@/lib/prices/model";

const money = (n: number | null) => (n === null ? "–" : formatEuro(n));

/** Cardmarket prices for each version of a card, with a link to its offers. */
export function PricePanel({ cardmarketId, price, variants }: { cardmarketId: number | null; price: CardPrice | null; variants: Variant[] }) {
  return (
    <section aria-labelledby="prices-heading" className="rounded-xl border border-border bg-surface">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-3">
        <h2 id="prices-heading" className="text-sm font-semibold">
          Cardmarket prices
        </h2>
        {cardmarketId !== null && <OffersLink cardmarketId={cardmarketId} label="See offers on Cardmarket" />}
      </div>
      {cardmarketId === null ? (
        <p className="px-4 pb-3 pt-2 text-sm text-muted">This card isn&apos;t matched to Cardmarket yet, so there&apos;s no price.</p>
      ) : (
        <>
          <div className="overflow-x-auto px-4">
            <table className="mt-2 w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr>
                  <th scope="col" className="py-1.5 pr-3 font-normal">
                    Version
                  </th>
                  <th scope="col" className="py-1.5 pr-3 text-right font-normal">
                    From
                  </th>
                  <th scope="col" className="py-1.5 pr-3 text-right font-normal">
                    Trend
                  </th>
                  <th scope="col" className="py-1.5 text-right font-normal">
                    30-day avg
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {variants.map((v) => {
                  const p = versionPrice(price, v);
                  return (
                    <tr key={v}>
                      <th scope="row" className="py-2 pr-3 text-left font-normal">
                        <a href={cardmarketUrl(cardmarketId, { variant: v })} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
                          {variantLabel(v)}
                        </a>
                      </th>
                      {p ? (
                        <>
                          <td className="py-2 pr-3 text-right tabular-nums">{money(p.from)}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{money(p.trend)}</td>
                          <td className="py-2 text-right tabular-nums">{money(p.avg30)}</td>
                        </>
                      ) : (
                        <td colSpan={3} className="py-2 text-right text-muted">
                          {v === "first_edition" ? "Not priced separately" : "No price"}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="px-4 pb-3 pt-2 text-xs text-muted">
            {price ? `From Cardmarket's price guide of ${guideDay(price.guide_date)}. ` : ""}
            &ldquo;From&rdquo; is the cheapest offer in any condition and language; follow the link for offers in a given condition.
          </p>
        </>
      )}
    </section>
  );
}

/** The figures for the version in a pocket, and its offers in that condition or better. */
export function PocketPrice({ cardmarketId, price, variant, condition }: { cardmarketId: number | null; price: CardPrice | null; variant: Variant; condition: Condition }) {
  if (cardmarketId === null) return null;
  const p = versionPrice(price, variant);
  return (
    <div className="space-y-1.5 rounded-xl border border-border px-4 py-3 text-sm">
      <p className="flex flex-wrap justify-between gap-x-4 gap-y-1">
        <span className="text-muted">Cardmarket</span>
        <span className="tabular-nums">
          {p ? (
            <>
              From {money(p.from)} · Trend {money(p.trend)}
            </>
          ) : variant === "first_edition" ? (
            "1st Edition not priced separately"
          ) : (
            "No price"
          )}
        </span>
      </p>
      <OffersLink cardmarketId={cardmarketId} variant={variant} condition={condition} label={`Offers in ${conditionLabel(condition)} or better`} />
    </div>
  );
}

function OffersLink({ cardmarketId, variant, condition, label }: { cardmarketId: number; variant?: Variant; condition?: Condition; label: string }) {
  return (
    <a
      href={cardmarketUrl(cardmarketId, { variant, condition })}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-sm text-accent underline-offset-2 hover:underline"
    >
      {label}
      <span aria-hidden="true">↗</span>
      <span className="sr-only">(opens Cardmarket in a new tab)</span>
    </a>
  );
}
