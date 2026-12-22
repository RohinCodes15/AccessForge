/** Marks a navigation as "choosing a city", which app/template.tsx animates as flying in. */
export const FLY_TRANSITION = "fly";

/** The city's name is one element on its card and on its page, so it travels between them. */
export const cityTitleTransition = (slug: string): string => `city-title-${slug}`;
