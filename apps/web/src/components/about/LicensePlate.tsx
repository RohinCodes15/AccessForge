import type { License } from "@/lib/credits";

/** A license as the plate it shares its name with. It swings when its card is pointed at. */
export function LicensePlate({ license: { name, href, asks } }: { readonly license: License }) {
  const face = (
    <>
      <span aria-hidden="true" className="absolute inset-x-3 top-2 flex justify-between">
        <Bolt />
        <Bolt />
      </span>
      <span className="font-display text-[1.375rem] leading-none font-extrabold">{name}</span>
      <span className="text-caption leading-tight font-semibold">{asks}</span>
    </>
  );
  const className =
    "af-plate relative inline-flex min-w-40 flex-col items-center gap-1 rounded-lg border-2 border-abyss bg-ink px-4 pt-5 pb-2.5 text-abyss shadow-card ring-2 ring-ink";
  return href ? (
    // Above the link that covers the whole card.
    <a href={href} className={`${className} z-10`}>
      {face}
    </a>
  ) : (
    <span className={className}>{face}</span>
  );
}

function Bolt() {
  return <span className="size-1.5 rounded-full bg-abyss/45" />;
}
