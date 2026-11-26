import Image from "next/image";

// Placeholder for the Overview home page (#80). For now it shows that the
// tokens, the fonts and the logo are wired up.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <Image
        src="/brand/juno-logo-dark.svg"
        alt="JUNO"
        width={167}
        height={60}
        loading="eager"
      />
      <span className="eyebrow">Movie tracking</span>
      <h1 className="text-4xl">Every movie you watch, in one place.</h1>
      <p className="text-text-muted">The app starts here.</p>
    </main>
  );
}
