"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { TIME_ZONE_COOKIE } from "@/lib/timezone";

// Tells the server the browser's time zone (#62): the stats count weeks and
// days in it. On the first visit the server counted in UTC; this sets the
// cookie and reloads the data once. It only reloads when the cookie changes,
// so a zone the server refuses (it falls back to UTC) cannot cause a loop.
// Not HttpOnly on purpose (JavaScript writes it); not a secret: the server
// validates it (lib/timezone.ts).
export function TimeZoneSync() {
  const router = useRouter();

  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!zone) return;
    const current = document.cookie
      .split("; ")
      .find((entry) => entry.startsWith(`${TIME_ZONE_COOKIE}=`))
      ?.slice(TIME_ZONE_COOKIE.length + 1);
    if (current && decodeURIComponent(current) === zone) return;

    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${TIME_ZONE_COOKIE}=${encodeURIComponent(zone)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    router.refresh();
  }, [router]);

  return null;
}
