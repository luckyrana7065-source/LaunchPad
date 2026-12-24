# Banners: ads and coupon codes

One banner shows at the top of Home, Jobs, Résumés, Interview and Career. You change it in the
Supabase dashboard; no app update is needed. With no banner running, the space closes up. (In
development it shows a dashed box, so you can see where it is.)

## Add one

Supabase dashboard → **Table Editor** → `banners` → **Insert row**. Or in the **SQL Editor**:

```sql
insert into public.banners (kind, title, body, code, link, ends_at)
values ('offer', '50% off interview coaching', 'For LaunchPad members, this week only.', 'LAUNCH50',
        'https://example.com/offer', now() + interval '7 days');
```

| Column | What it does |
|---|---|
| `kind` | `ad` (labelled “Ad”) or `offer` (labelled “Offer”). Anything someone pays you to show is an `ad`. |
| `title` | The main line, up to 60 characters. |
| `body` | A second line, up to 140 characters. Optional. |
| `sponsor` | Who is advertising: “Ad · Acme Academy”. Optional. |
| `code` | A coupon code people copy with one tap. 3 to 24 letters, digits, `-` or `_`. Optional. |
| `link` | Opens when the banner is tapped. Must start with `https://`. Optional. |
| `starts_at`, `ends_at` | When it runs. An empty `ends_at` means until you switch it off. |
| `priority` | With several running, the highest shows first; when someone closes it, they see the next. |
| `active` | Untick to stop a banner at once. |

People see a change within about five minutes of using the app.

## Rules

- **The same for everyone.** The privacy notice says we don't use people's data for advertising. Don't
  choose banners by anything about a person, and don't record who saw or tapped one, without first
  changing the notice and asking everyone to agree again (`docs/privacy.md`).
- **Closed means closed.** A closed banner doesn't come back on that phone. To show it again, add a new row.
- **Coupons:** the app shows the code. It doesn't check or redeem it; the shop does.
- The app can only read banners that are running (`supabase/tests/rls_test.sql`).
- Code: `src/features/banners`.
