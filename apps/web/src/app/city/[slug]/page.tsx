import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CityBarrierMap } from "@/components/barriers/CityBarrierMap";
import { ChicagoTrip } from "@/components/home/ChicagoTrip";
import { CITIES, findCity } from "@/lib/cities";
import { loadCityRows } from "@/lib/city-rows";

type Props = { readonly params: Promise<{ slug: string }> };

// Arriving waits for the page itself, so the city's name can travel here from the card that was
// chosen. A placeholder would break that move, and every city is prebuilt anyway.
export const instant = false;

export function generateStaticParams() {
  return CITIES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: findCity((await params).slug)?.name };
}

export default async function Page({ params }: Props) {
  const city = findCity((await params).slug);
  if (!city) notFound();
  // Keyed, so each city opens its own map and flies in.
  return (
    <>
      <CityBarrierMap key={city.slug} city={city} rows={await loadCityRows(city.slug)} />
      {city.slug === "chicago" && <ChicagoTrip />}
    </>
  );
}
