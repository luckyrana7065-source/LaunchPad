# Aspirole logo

**The One Line.** The n flows into the s in one unbroken line that ends in an orange dot moving forward: one continuous career, not a restart.

**Renamed to Aspirole (2026-12-31).** The name (wordmark, lockups, employer lockups) now reads "aspirole". The mark is still the n-and-s line drawn for NaukriSwitch: a new mark for Aspirole is a separate design change.

![All logo files at a glance](preview.png)

These files are not used by the app yet. The app still uses `assets/images/` and `assets/brand/logo.svg`.

## Which file to use

| Where | File |
|---|---|
| Instagram profile picture | `social/instagram-profile.png` (1080 × 1080; the mark stays inside the circle crop) |
| Website header, light background | `web/logo.svg` |
| Website header, dark background | `web/logo-on-dark.svg` |
| Browser tab | `web/favicon.ico`, `web/favicon.svg` |
| iPhone home screen bookmark | `web/apple-touch-icon.png` |
| Installable web app | `web/site.webmanifest`, `web/icon-192.png`, `web/icon-512.png`, `web/icon-maskable-512.png` |
| Employer portal header | `employer/logo.svg` (light) or `employer/logo-on-dark.svg` (dark); PNGs alongside |
| Employer portal browser tab | `employer/favicon.ico` (the same icon as the main site) |
| Mobile app (same names and sizes as `assets/images/`) | everything in `app/` |
| Google Play listing | `app/play-store-icon.png` |
| Documents, slides, press | `svg/` (vector) or `png/` (transparent PNG) |

## Website: the lines for the page's `<head>`

Put the contents of `web/` at the root of the site, then:

```html
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#4338CA">
```

And in the header: `<img src="/logo.svg" alt="Aspirole" height="32">`

## Mobile app, when you're ready to switch

Copy the files in `app/` over the ones with the same names in `assets/images/`. They're the same sizes, and the Android icon background and splash background stay `#4338CA`, so `app.json` needs no colour change. Renaming the app itself (its name, scheme and bundle ID) is a separate change.

## The parts

| File | What it is |
|---|---|
| `svg/mark.svg` | The mark on light backgrounds |
| `svg/mark-on-dark.svg` | The mark on indigo or dark backgrounds |
| `svg/mark-black.svg`, `svg/mark-white.svg` | One colour: printing, stamps, embroidery, watermarks |
| `svg/mark-small.svg`, `svg/mark-small-on-dark.svg` | The small cut (the n's arch and the dot) for 24 px and below |
| `svg/app-icon.svg`, `svg/app-icon-small.svg` | The mark on its rounded indigo tile |
| `svg/wordmark.svg`, `svg/wordmark-on-dark.svg` | The name alone |
| `svg/lockup.svg`, `svg/lockup-on-dark.svg` | The mark and the name side by side |

## Colours

| Name | Hex | Used for |
|---|---|---|
| Indigo | `#4338CA` | The tile, the mark on light backgrounds, "role" |
| Ink | `#1E1B4B` | "aspi", dark backgrounds |
| Orange | `#FF7A45` | The dot on indigo or dark backgrounds |
| Deep orange | `#EA580C` | The dot on white (plain orange is too faint there) |
| Lilac | `#C7CBFF` | "aspi" on dark backgrounds |

## Rules

- **Minimum size:** the full mark down to 32 px; below that, use the small cut. The lockup no smaller than 100 px wide.
- **Clear space:** keep empty space around the logo at least as wide as the dot is tall, twice that is better.
- **Keep the dot orange** whenever you use colour. In one-colour versions it takes the same colour as the line.
- **Don't** stretch it, rotate it, add shadows or outlines, recolour the line, or set the name in another font.

## Type

The name is set in **Outfit** (Google Fonts, SIL Open Font License): "aspi" in Medium (500), "role" in ExtraBold (800), letter spacing −2%. In these files the letters are already converted to shapes, so they look the same everywhere without installing the font.
