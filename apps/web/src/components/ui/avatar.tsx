import Image from "next/image";

import { cn } from "@/lib/utils";

import { OnlineDot } from "./online-dot";

const sizes = {
  xs: { box: "size-(--avatar-xs) text-2xs", px: 32 },
  sm: { box: "size-(--avatar-sm) text-sm", px: 36 },
  md: { box: "size-(--avatar-md) text-sm", px: 40 },
  lg: { box: "size-(--avatar-lg) text-base", px: 48 },
  xl: { box: "size-(--avatar-xl) text-xl", px: 80 },
  "2xl": { box: "size-(--avatar-2xl) text-3xl", px: 112 },
} as const;

export type AvatarSize = keyof typeof sizes;

type AvatarProps = {
  name: string;
  src?: string | null;
  size?: AvatarSize;
  // Shows the dot. Leave it out where presence does not matter.
  status?: "online" | "offline";
  // Colour of the ring around the dot: the background the avatar sits on.
  ringClassName?: string;
  className?: string;
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : name.slice(0, 2);
  return letters.toUpperCase();
}

// User picture, or the default avatar (initials) when there is none.
// Decorative: the name is always written next to it, so alt is empty.
export function Avatar({ name, src, size = "md", status, ringClassName, className }: AvatarProps) {
  const s = sizes[size];
  return (
    <span className={cn("relative inline-flex shrink-0", s.box, className)}>
      {src ? (
        <Image src={src} alt="" width={s.px} height={s.px} className="size-full rounded-full object-cover" />
      ) : (
        <span
          aria-hidden="true"
          className="flex size-full items-center justify-center rounded-full bg-accent-muted font-semibold text-accent"
        >
          {initials(name)}
        </span>
      )}
      {status && (
        <OnlineDot status={status} ringClassName={ringClassName} className="absolute right-0 bottom-0" />
      )}
    </span>
  );
}
