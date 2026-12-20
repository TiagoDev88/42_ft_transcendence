# JUNO logo

The mark is **Juno**, a seal-point Siamese cat drawn in cartoon style: round cream face, dark brown ears, brown mask, big blue eyes with highlights, "w" mouth and whiskers, head slightly tilted. The previous flat version is kept in `v1-flat/`. In the app logo (`juno-logo-dark.svg`) the head stands alone, 1.3 times larger, with no background, and her ears use the mask brown so they show on the dark background. The mark, the light logo and the favicon keep the amber circle (`#D39B5B`): a browser tab needs a background. The wordmark is **Fraunces SemiBold**, the display font of the design system, converted to paths (the SVGs work without the font installed).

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
| Circle (mark, light logo, favicon only) | `#D39B5B` |
| Face | `#F3E9D8` |
| Ears | `#3B2A20` · `#6B4A38` in `juno-logo-dark.svg` |
| Mask | `#6B4A38` |
| Outline, nose, mouth, whiskers | `#24180F` |
| Inner ears | `#8A6650` |
| Eyes | `#8EC3EE` · `#5A9FD9` (the app accent) in `juno-logo-dark.svg` |
| Wordmark | `#5A9FD9` (the app accent) in `juno-logo-dark.svg` · `#0B0B0C` on light |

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
The app uses `juno-logo-dark.svg` from `public/brand/`; the browser icons come from `nextjs-app/`.

## Rules
- Minimum size: mark 16 px, full logo 24 px tall.
- Free space around the logo: at least half the height of the mark.
- Do not change the colours, stretch, rotate, or add shadows. On photos, use the mark alone.
