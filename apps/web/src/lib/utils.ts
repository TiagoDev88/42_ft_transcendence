import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// tailwind-merge only knows Tailwind's default font sizes. Without this, our
// text-2xs and text-md (tokens.css) would be read as colours, and
// cn("text-2xs", "text-accent") would drop the size.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["2xs", "md"] }],
    },
  },
});

// Merges class lists and resolves Tailwind conflicts (D-4):
// cn("px-4", condition && "px-6") -> "px-6"
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
