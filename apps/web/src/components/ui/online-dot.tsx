import { cn } from "@/lib/utils";

type OnlineDotProps = {
  status: "online" | "offline";
  // Colour of the ring: the background the dot sits on (ring-bg, ring-surface…).
  ringClassName?: string;
  className?: string;
};

// Green when online, grey when offline. Decorative: always say "Online" or
// "Last seen …" in text next to it, so colour is not the only signal.
export function OnlineDot({ status, ringClassName = "ring-bg", className }: OnlineDotProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-2.5 shrink-0 rounded-full ring-2",
        status === "online" ? "bg-success" : "bg-icon-off",
        ringClassName,
        className,
      )}
    />
  );
}
