# Claude bridge: AI calls on your Claude subscription

> **Since 2026-12-25 the app's AI can use Anthropic's API instead** (`_shared/claude-api.ts`): set
> the `ANTHROPIC_API_KEY` secret in Supabase and every call goes there, for everyone. The bridge is
> used only while that secret is not set. Steps: `docs/go-live.md`, step 17.

Without the API key, every AI call LaunchPad makes goes through the **bridge**: the **Claude Agent
SDK** on your own computer, signed in with your Claude subscription. Without the bridge either, AI
features show "AI unavailable".

**Use it only for yourself.** A Claude subscription is for your own use. Anthropic's terms don't let
an app offer claude.ai sign-in, or a subscription's usage, to other people. Before anyone else uses
LaunchPad, it needs a different setup: [ai-at-scale.md](ai-at-scale.md).

## How it works

```
App ─▶ Supabase Edge Function ─▶ tunnel (https) ─▶ bridge on your computer ─▶ Agent SDK ─▶ Claude
          (same checks, quotas,                       (tools/claude-bridge)     (your sign-in)
           schemas and ai_calls)
```

- The Edge Functions decide everything as before: prompts, models per feature
  (`_shared/models.ts`), quotas, input checks and output schemas. `_shared/claude.ts` sends each
  call to the bridge (`_shared/claude-bridge.ts`).
- Each call is one Agent SDK `query()` with LaunchPad's own system prompt. It has **no tools**, no
  MCP servers, no skills or plugins, no settings files and no saved session, and it runs in an empty
  temporary folder. Nothing on your computer is in reach. Structured answers use the SDK's JSON
  Schema output, which is made from the same zod schema, and the Edge Function still checks them
  with that schema.
- Streaming (the résumé summary) streams through the bridge too.
- The bridge removes `ANTHROPIC_API_KEY` from its own environment, so even if one is set on your
  computer, the SDK uses your Claude sign-in.
- `ai_calls` rows still record each call's tokens and model, with cost 0, because a subscription has
  no per-call bill. Function logs show `"via":"agent_sdk"`.

## Good to know

- **Your computer must be on.** The bridge and the tunnel both have to be running. When they aren't,
  AI features fail with the usual "AI unavailable" message.
- **Each call has a start-up of about 1 to 2 seconds,** because the SDK starts a Claude Code
  process per call.
- **Your subscription's usage limits apply,** and they are shared with your own use of Claude and
  Claude Code. When you hit a limit, AI features show "AI unavailable" until it resets.
- At most 3 calls run at once (`BRIDGE_MAX_CONCURRENT`); the rest wait their turn.
- There is no per-call `max_tokens` cap. The output schema and the Edge Function's checks still apply.
- The [AI tests](ai-tests.md) run through the bridge too: start it, then `npm run evals` in a second window.
  They take two of its three places, so the app keeps one. The weekly prompt improver on GitHub runs its own
  bridge; see [GitHub Actions](#github-actions).

## Set it up

You need Node 20 or later, and Claude Code signed in with your subscription on the computer that
runs the bridge. Run `claude` once and sign in with your Claude account if you haven't.

1. **Install.**

   ```bash
   cd tools/claude-bridge && npm install
   ```

2. **Make a secret.** Supabase and the bridge share it. Keep it to yourself and never put it in
   the app.

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

3. **Start the bridge** with that secret in place of `<secret>`. It listens on
   `127.0.0.1:8787` only.

   ```bash
   BRIDGE_SECRET=<secret> npm start
   ```

   On Windows PowerShell: `$env:BRIDGE_SECRET="<secret>"; npm start`

4. **Open a tunnel** in a second terminal, so Supabase can reach it over HTTPS. With Cloudflare's
   free quick tunnel ([install `cloudflared`](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)):

   ```bash
   cloudflared tunnel --url http://localhost:8787
   ```

   It prints an address like `https://something-random.trycloudflare.com`. A quick tunnel gets a new
   address each time it starts, so repeat step 5 then. A named Cloudflare tunnel, or ngrok with a
   fixed domain, keeps one address.

5. **Tell Supabase**, with the tunnel address and the same secret:

   ```bash
   npx supabase secrets set CLAUDE_BRIDGE_URL=https://something-random.trycloudflare.com CLAUDE_BRIDGE_SECRET=<secret>
   ```

   Or use the Dashboard: Edge Functions → Secrets. Only `https://` addresses are used (or
   `http://localhost` for local runs).

6. **Deploy the functions** so they have the bridge code. Later secret changes need no
   redeploy.

   ```bash
   npx supabase functions deploy
   ```

7. **Check it.** `curl https://something-random.trycloudflare.com/health` should print
   `{"ok":true}`. Then scan a job in the app: the bridge terminal prints one line per call (route,
   model, time, tokens; never prompts or answers).

## A fixed address with ngrok (recommended)

A Cloudflare quick tunnel gets a new address every time, so you have to update `CLAUDE_BRIDGE_URL`
each time. ngrok's free plan gives you **one address that never changes**, so you set it in Supabase
once. Then a single command starts the bridge and the tunnel together, and on a Mac it keeps the
computer awake while they run.

**Once:**

1. **Make a free ngrok account** at [ngrok.com](https://ngrok.com) and sign in.
2. **Install ngrok:**

   ```bash
   brew install ngrok
   ```

3. **Connect it to your account.** In the ngrok dashboard, open **Your Authtoken** and copy the
   token, then run this (with the token in place of `<token>`):

   ```bash
   ngrok config add-authtoken <token>
   ```

4. **Get your free fixed address.** In the ngrok dashboard, open **Domains** and create your free
   domain. It looks like `something-something.ngrok-free.app` (newer accounts get `.ngrok-free.dev`). Copy it exactly.
5. **Save the secret and the address** in a file the bridge reads. Create
   `tools/claude-bridge/.env` with these two lines (your secret, your address):

   ```
   BRIDGE_SECRET=<your secret>
   NGROK_DOMAIN=something-something.ngrok-free.app
   ```

   The file stays on your computer: git ignores it.
6. **Tell Supabase the fixed address** (the same secret as in the file):

   ```bash
   npx supabase secrets set CLAUDE_BRIDGE_URL=https://something-something.ngrok-free.app CLAUDE_BRIDGE_SECRET=<your secret>
   ```

7. **Deploy once**, so the functions skip ngrok's warning page:

   ```bash
   npx supabase functions deploy
   ```

**Every time** you want to use the app, run this in `tools/claude-bridge` and leave the window open:

```bash
npm run up
```

After a `git pull` that changed the bridge, stop it with Ctrl+C and start it again: it keeps running the old code until then.

It shows `LaunchPad Claude bridge on …` and `Tunnel: https://…`. Ctrl+C stops both. Nothing needs
changing in Supabase.

To check it, open `https://something-something.ngrok-free.app/health` in a browser on your phone.
It should show `{"ok":true}` (ngrok may show a warning page first; tap **Visit Site**).

If `npm run up` says the address is already in use, an earlier ngrok is still running: close that
window, or run `pkill ngrok`, and start again.

## GitHub Actions

The weekly prompt improver (`.github/workflows/improve-prompts.yml`) is the only workflow that
makes AI calls. It runs the bridge on the GitHub runner itself, at `127.0.0.1`, for that one run,
signed in with a Claude subscription token. It needs no tunnel, and your computer doesn't have to be
on. Without the token the workflow skips itself with a notice.

1. **Make a token** on your computer. This signs in with your Claude account and prints a
   long-lived token for your subscription:

   ```bash
   claude setup-token
   ```

2. **Add it to GitHub.** Go to your repository → Settings → Secrets and variables → Actions → New
   repository secret. Name it `CLAUDE_CODE_OAUTH_TOKEN` and paste the token as the value. Or, with
   the GitHub CLI (it asks for the value, so the token doesn't go in your shell history):

   ```bash
   gh secret set CLAUDE_CODE_OAUTH_TOKEN
   ```

3. **Check it** from Actions → "Improve AI prompts (weekly)" → Run workflow, with "Dry run" ticked.
   The run shows the notice "AI calls use your Claude subscription", and its last step lists one
   line per AI call.

Each run makes at most 17 AI calls (one draft, and the feature's few core cases with the old and the new
prompt), which count toward your subscription's usage limits. The token lasts about a year; when it ends,
the run fails at its first AI call, and you make a new one with step 1.

The other workflows (CI and deploy) make no AI calls and need no change.

## Stop it

Press Ctrl+C in the bridge and tunnel terminals. AI features then show "AI unavailable" until you
start both again (and, with a quick tunnel, set the new address in step 5).

## Remove the old API key

Nothing reads `ANTHROPIC_API_KEY` any more. Delete it from both places:

```bash
npx supabase secrets unset ANTHROPIC_API_KEY
```

```bash
gh secret delete ANTHROPIC_API_KEY
```

Or in the dashboards: Supabase → Edge Functions → Secrets, and GitHub → Settings → Secrets and
variables → Actions. You can also revoke the key in the Anthropic Console.

## Security

- Every request needs `Authorization: Bearer <secret>`, compared in constant time; without it the
  bridge answers 401. Anyone who learns the secret could use your subscription through the tunnel
  address, so if it leaks, make a new one (steps 2, 3 and 5).
- The bridge accepts only a model name, a system prompt, content blocks (text, images, PDFs), a JSON
  schema and an effort level. It never runs tools, so a résumé or job post can't make it read files
  or run commands. Prompts are sent as written (`verbatimPrompts`), so `@file` and `/command` text in
  a résumé is just text.
- Résumé and job content goes from Supabase through the tunnel provider to your computer, and from
  there to Anthropic. It isn't stored on the way: the bridge keeps no sessions or logs of content.
- Request bodies are capped at 30 MB.

## Code

- `tools/claude-bridge/server.mjs`: the HTTP server (`/v1/json`, `/v1/stream` as NDJSON, `/health`).
- `tools/claude-bridge/bridge.mjs`: request checks, `query()` options, reading results.
- `tools/claude-bridge/bridge.test.mjs`: tests with a fake `query()` (`node --test`). They run in CI
  without installing the SDK.
- `supabase/functions/_shared/claude-bridge.ts`: the Edge Function side.
- `supabase/functions/_shared/claude-bridge.deno.test.ts`: tests against a fake bridge, including
  every error, a dropped stream, a cancel, and that every AI output schema converts to JSON Schema.
