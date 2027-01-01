# Aspirole logo

**Pilot's wings.** Four white feathers a side spread from an orange badge that carries an A: the
wings a co-pilot earns. Aspirole is the co-pilot beside you in your career, and the wings are
where it takes you. Chosen by the owner on 2027-01-01 (`docs/DECISIONS.md`); it replaced the
n-and-s line drawn for NaukriSwitch.

![All logo files at a glance](preview.png)

**The mark sits straight on the page.** No box, tile or circle round it, anywhere in the product:
white wings and the orange badge on dark, indigo and brand backgrounds; indigo wings and the deep
orange badge on white and light ones. The rounded indigo tile is only for the app icon, favicons
and other icons where the platform needs a square (owner, 2027-01-01). The app draws the same shapes
(`src/components/ui/logo-motion.ts`) and a test checks every copy matches
(`src/components/ui/logo-artwork.test.ts`).

## Which file to use

| Where | File |
|---|---|
| WhatsApp and Instagram profile picture | `social/profile-picture.png` (1080 × 1080, no see-through pixels; source `social/profile-picture.svg`). Both apps crop it to a circle: the wings reach about 82% of the way to the edge, big enough to read in a chat list, and never cut off |
| Website header | `web/public/logo.svg` (light) or `web/public/logo-on-dark.svg` (dark) |
| Browser tab | `web/public/favicon.ico`, `web/public/favicon.svg` |
| iPhone home screen bookmark | `web/public/apple-touch-icon.png` |
| Installable web app | `web/public/site.webmanifest`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` |
| Employer portal header | `web/public/brand/employer-logo.svg` (light) or `employer-logo-on-dark.svg` (dark) |
| Mobile app: icon, Android adaptive icon, splash, favicon | `assets/images/` (named in `app.json`) |
| Google Play listing | `png/play-store-icon.png` |
| Documents, slides, press | `svg/` (vector) or `png/` (transparent PNG) |

## The parts

| File | What it is |
|---|---|
| `svg/app-icon.svg` | The mark on its rounded indigo tile: only for app and site icons, where a square is needed |
| `svg/mark-on-dark.svg` | The mark alone, for indigo or dark backgrounds |
| `svg/mark.svg` | The mark alone for white and light backgrounds: indigo wings, deep orange badge |
| `svg/mark-black.svg`, `svg/mark-white.svg` | One colour, the A cut out of the badge: printing, stamps, embroidery, watermarks |
| `svg/app-icon-small.svg`, `svg/mark-small.svg`, `svg/mark-small-on-dark.svg` | The small cut for 32 px and below: three thicker feathers a side and a plain badge (an A that small is a smudge) |
| `svg/wordmark.svg`, `svg/wordmark-on-dark.svg` | The name alone |
| `svg/lockup.svg`, `svg/lockup-on-dark.svg` | The mark and the name side by side, no tile: the badge is 0.85 of the name's x-height and centred on it, and the wings start the line |

## Colours

| Name | Hex | Used for |
|---|---|---|
| Indigo | `#4338CA` | The wings on white, "role", the app icon's tile |
| White | `#FFFFFF` | The wings on dark and brand backgrounds, and the A everywhere |
| Orange | `#FF7A45` | The badge on dark and brand backgrounds |
| Deep orange | `#EA580C` | The badge on white (plain orange is too faint there) |
| Ink | `#1E1B4B` | "aspi", dark backgrounds |
| Lilac | `#C7CBFF` | "aspi" on dark backgrounds |

## Rules

- **Minimum size:** the full mark down to 48 px; at 32 px and below, the small cut. The lockup no smaller than 100 px wide.
- **Clear space:** keep empty space around the logo at least as wide as the badge, twice that is better.
- **Keep the badge orange** whenever you use colour. In one-colour versions it takes the wings' colour and the A is cut out.
- **Don't** put the mark in a box, tile or circle on a page (the tile is for icons only), put the white wings on a light background, stretch or rotate the logo, add shadows or outlines, recolour the wings or the badge, or set the name in another font.

## Type

The name is set in **Outfit** (Google Fonts, SIL Open Font License): "aspi" in Medium (500), "role" in ExtraBold (800), letter spacing −2%. In these files the letters are already converted to shapes, so they look the same everywhere without installing the font.
