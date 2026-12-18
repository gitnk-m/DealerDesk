import * as React from "react";

/**
 * The last value that wasn't null/undefined. Dialogs opened from state (`open={!!item}`) use it
 * so their text doesn't go blank while the closing animation plays after `item` is cleared.
 */
export function useLastDefined(value) {
  const ref = React.useRef(value);
  if (value !== null && value !== undefined) ref.current = value;
  return ref.current;
}
