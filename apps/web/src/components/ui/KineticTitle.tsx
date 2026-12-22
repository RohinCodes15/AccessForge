import { Fragment, type CSSProperties } from "react";

// Page title whose words tumble into place one after another (CSS only, see af-word in
// globals.css). The words are the real text, once, with ordinary spaces between them, so copying,
// searching and screen readers all get the plain sentence.
export function KineticTitle({ text }: { readonly text: string }) {
  return text.split(" ").map((word, index) => (
    <Fragment key={`${word}-${index}`}>
      {index > 0 ? " " : null}
      <span className="af-word" style={{ "--i": index } as CSSProperties}>
        {word}
      </span>
    </Fragment>
  ));
}
