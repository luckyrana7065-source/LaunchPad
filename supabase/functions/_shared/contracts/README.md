# Shared contracts

Plain TypeScript + zod, no Deno or React Native APIs. Imported by:

- Edge Functions (Deno) via relative paths, with `zod` mapped in `supabase/functions/deno.json`.
- The app via the `@contracts/*` path alias (tsconfig + jest `moduleNameMapper`).

Keep these files dependency-free apart from `zod`, so both runtimes can load them.
Changing a schema here changes the API between the app and the server: update both sides and their tests together.
