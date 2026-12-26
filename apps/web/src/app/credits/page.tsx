import type { Metadata } from "next";
import { SourceCard } from "@/components/about/SourceCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { DATA_SOURCES, TYPE_AND_CODE, WAITING_SOURCES } from "@/lib/credits";
import { findNavItem } from "@/lib/navigation";

const item = findNavItem("/credits");

export const metadata: Metadata = { title: item.label };

export default function CreditsPage() {
  const [openStreetMap, ...others] = DATA_SOURCES;
  return (
    <>
      <PageHeader title={item.label} view="credits">
        {item.description}
      </PageHeader>
      <div className="af-page space-y-20 py-14 sm:space-y-28 sm:py-20">
        <div className="grid gap-6 md:grid-cols-2">
          <SourceCard source={openStreetMap} className="md:col-span-2 md:min-h-104 md:pr-[52%]">
            {/* Its own data, drawn: the streets around Fremont's station. */}
            <div
              aria-hidden="true"
              className="absolute inset-y-0 right-0 hidden w-1/2 overflow-hidden rounded-r-card mask-l-from-50% mask-l-to-100% md:block"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- a small vector file, nothing to optimise */}
              <img
                src="/city-models/fremont.svg"
                alt=""
                className="absolute top-1/2 left-1/2 size-[46rem] max-w-none -translate-1/2 transition-transform duration-[1400ms] ease-out-long group-hover:scale-112"
              />
            </div>
          </SourceCard>
          {others.map((source) => (
            <SourceCard key={source.name} source={source} />
          ))}
        </div>

        <section aria-labelledby="waiting-heading">
          <h2 id="waiting-heading" className="af-h2">
            Loaded or ready, but not on any page yet
          </h2>
          <ul className="mt-6">
            {WAITING_SOURCES.map(({ name, by, href, license }) => (
              <li
                key={name}
                className="grid items-baseline gap-x-8 gap-y-1 border-t border-line/60 py-5 sm:grid-cols-[1fr_9rem]"
              >
                <div>
                  <a href={href} className="af-link font-bold">
                    {name}
                  </a>
                  <p className="mt-1 text-muted">{by}</p>
                </div>
                <p className="font-display font-bold sm:text-right">{license}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="made-with-heading">
          <h2 id="made-with-heading" className="af-h2">
            Type, code and the photo model
          </h2>
          <dl className="mt-6 grid gap-x-16 md:grid-cols-2">
            {TYPE_AND_CODE.map(({ name, use, license }) => (
              <div
                key={name}
                className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 border-t border-line/60 py-4"
              >
                <dt className="font-bold">{name}</dt>
                <dd className="font-display text-small font-bold">{license}</dd>
                <dd className="col-span-2 text-muted">{use}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </>
  );
}
