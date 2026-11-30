"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};
const format = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });

// Today's date in the user's time zone. Rendered in the browser: on the server
// the page can be built ahead of time, and the date would be frozen.
export function Today() {
  const today = useSyncExternalStore(
    noop,
    () => format.format(new Date()),
    () => null,
  );
  return <span>{today}</span>;
}
