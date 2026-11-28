# JUNO logo

The mark is **Juno**, a seal-point Siamese cat drawn in cartoon style: round cream face, dark brown ears, brown mask, big blue eyes with highlights, "w" mouth and whiskers, head slightly tilted. The previous flat version is kept in `v1-flat/`. She sits in an amber circle (`accent` `#D39B5B`), the same way the logo sits in the sidebar of the Overview design. The wordmark is **Fraunces SemiBold**, the display font of the design system, converted to paths (the SVGs work without the font installed).

![preview](preview.png)

## Files

| File | Use |
|---|---|
| `juno-mark.svg` | The cat alone: favicon, avatar of the app, loading screen, small spaces |
| `juno-logo-dark.svg` | **Main logo**, on dark backgrounds (sidebar, login) |
| `juno-logo-light.svg` | On light backgrounds (README, slides) |
| `juno-logo-*-caps.svg` | Alternative with "JUNO" in capitals (to choose) |
| `png/` | Mark at 16–1024 px, logos at 1004×360 (README, presentations) |
| `nextjs-app/` | `favicon.ico`, `icon.svg`, `apple-icon.png`: copy them into `src/app/`, Next.js picks them up automatically |

## Colours

| Part | Colour |
|---|---|
| Circle | `#D39B5B` (accent) |
| Face | `#F3E9D8` |
| Ears | `#3B2A20` |
| Mask | `#6B4A38` |
| Outline, nose, mouth, whiskers | `#24180F` |
| Inner ears | `#8A6650` |
| Eyes | `#8EC3EE` (the only blue in JUNO: keep it for the logo) |
| Wordmark | `#F5F5F5` on dark · `#0B0B0C` on light |

## In the code

```tsx
// components/layout/Logo.tsx
import Image from "next/image";
import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" aria-label="JUNO, go to Overview">
      <Image src="/brand/juno-logo-dark.svg" alt="JUNO" width={112} height={40} loading="eager" />
    </Link>
  );
}
```
Put `juno-logo-dark.svg` and `juno-mark.svg` in `public/brand/`.

## Rules
- Minimum size: mark 16 px, full logo 24 px tall.
- Free space around the logo: at least half the height of the mark.
- Do not change the colours, stretch, rotate, or add shadows. On photos, use the mark alone.
