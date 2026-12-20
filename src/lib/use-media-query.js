import * as React from "react";

/** True while the media query matches, e.g. useMediaQuery("(max-width: 767px)"). Follows window resizes. */
export function useMediaQuery(query) {
  const get = () => typeof window !== "undefined" && window.matchMedia(query).matches;
  const [matches, setMatches] = React.useState(get);
  React.useEffect(() => {
    const list = window.matchMedia(query);
    const onChange = () => setMatches(list.matches);
    onChange();
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

/** Phones: narrower than Tailwind's md breakpoint (768px). Lists show cards instead of tables here. */
export const useIsPhone = () => useMediaQuery("(max-width: 767px)");
