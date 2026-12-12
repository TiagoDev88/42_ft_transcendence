// /login or /register, keeping where to go afterwards (?next=), so someone
// sent to log in from a private page lands back on it after signing up too.
// `next` must already have gone through safeNextPath.
export function authHref(path: "/login" | "/register", next: string): string {
  return next === "/" ? path : `${path}?next=${encodeURIComponent(next)}`;
}

export function AuthHeading({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h1 className="text-3xl">{title}</h1>
      <p className="text-base text-text-muted">{text}</p>
    </div>
  );
}
