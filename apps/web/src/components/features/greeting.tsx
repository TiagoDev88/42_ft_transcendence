"use client";

import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

function partOfDay(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  return "evening";
}

// "Good evening, Maya." (#80). The time of day is the user's, so it is read in
// the browser: the server (UTC) renders "Hello, Maya." and the browser swaps it
// right after loading, without a hydration mismatch.
export function Greeting({ name }: { name: string }) {
  const part = useSyncExternalStore(noSubscribe, partOfDay, () => null);
  return <>{part ? `Good ${part}, ${name}.` : `Hello, ${name}.`}</>;
}
