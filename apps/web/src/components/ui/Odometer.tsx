import type { CSSProperties } from "react";

const DIGIT = /\d/;

/**
 * A number whose digits roll to each new value like an odometer. Screen readers and page search
 * get the plain text once; the rolling digits are drawn by CSS (af-digit) and hidden from both.
 * With `isRollingIn`, the digits also roll up from zero when the number first appears.
 */
export function Odometer({
  text,
  isRollingIn = false,
  className = "",
}: {
  readonly text: string;
  readonly isRollingIn?: boolean;
  readonly className?: string;
}) {
  const characters = Array.from(text);
  return (
    <span className={`relative inline-flex ${className}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="inline-flex">
        {characters.map((character, index) => {
          // Counted from the right, so the ones column stays the ones column as numbers grow.
          const place = characters.length - index;
          return DIGIT.test(character) ? (
            <span
              key={place}
              data-digit={character}
              className={`af-digit ${isRollingIn ? "af-digit-in" : ""}`}
              style={{ "--digit": character, "--place": place } as CSSProperties}
            />
          ) : (
            <span key={place} className="af-digit-mark" data-mark={character} />
          );
        })}
      </span>
    </span>
  );
}
