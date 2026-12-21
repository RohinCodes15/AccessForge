import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CityMap } from "@/components/city/CityMap";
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
      <PageHeader title={city.name} eyebrow="Demo city">
        Four public places people travel to. These are demo places: AccessForge has not checked how
        accessible they are.
      </PageHeader>
      <nav aria-label="Choose a city" className="mb-6">
        <ul className="flex flex-wrap gap-3">
          {CITIES.map((item) => (
            <li key={item.slug}>
              <Link
                href={`/city/${item.slug}`}
                aria-current={item.slug === slug ? "page" : undefined}
                className="af-button-secondary aria-[current=page]:border-accent aria-[current=page]:underline"
              >
                {item.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="space-y-5">
        {/* Keyed, so each city opens its own map and flies in. */}
        <CityMap key={slug} center={city.center} />
        <Card title={`Places in ${city.name}`}>
          <ul className="space-y-4">
            {city.places.map((place) => (
              <li key={place.name}>
                <a href={place.official_site} className="af-link">
                  {place.name}
                </a>
                <p>
                  {CATEGORY_LABELS[place.category]} · {place.address}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
