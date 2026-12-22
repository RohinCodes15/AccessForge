import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CityBarrierMap } from "@/components/barriers/CityBarrierMap";
import { cityTitleTransition } from "@/components/home/fly-transition";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { CITIES, findCity } from "@/lib/cities";

type Props = { readonly params: Promise<{ slug: string }> };

const CATEGORY_LABELS: Readonly<Record<string, string>> = {
  hospital: "Hospital",
  transit_station: "Transit station",
  library: "Library",
  school: "School",
};

export function generateStaticParams() {
  return CITIES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: findCity((await params).slug)?.name };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const city = findCity(slug);
  if (!city) notFound();
  return (
    <>
      <PageHeader title={city.name} eyebrow="Demo city" transitionName={cityTitleTransition(slug)}>
        Sidewalk barriers where we have data, and four public places people travel to. AccessForge
        has not checked the barriers or how accessible the places are.
      </PageHeader>
      <nav aria-label="Choose a city" className="mb-6">
        <ul className="flex flex-wrap gap-3">
          {CITIES.map((item) => (
            <li key={item.slug}>
              <Link
                href={`/city/${item.slug}`}
                aria-current={item.slug === slug ? "page" : undefined}
                className="af-button-secondary aria-[current=page]:border-ink aria-[current=page]:bg-marker"
              >
                {item.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="space-y-5">
        {/* Keyed, so each city opens its own map and flies in. */}
        <CityBarrierMap key={slug} slug={slug} center={city.center} />
        <Card title={`Places in ${city.name}`}>
          <ul className="space-y-4">
            {city.places.map((place) => (
              <li key={place.name}>
                <a href={place.official_site} className="af-link">
                  {place.name}
                </a>
                <p>
                  {CATEGORY_LABELS[place.category]}, {place.address}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
