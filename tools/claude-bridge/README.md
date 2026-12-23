# LaunchPad Claude bridge

Runs LaunchPad's AI calls through the Claude Agent SDK on your own computer, signed in with your
Claude subscription, in place of the API key. For personal use only.

Setup, how it works, limits and security: [docs/claude-bridge.md](../../docs/claude-bridge.md).

```bash
npm install
npm run up      # bridge + fixed ngrok address, from .env (BRIDGE_SECRET, NGROK_DOMAIN)
npm start       # the bridge alone (BRIDGE_SECRET in the shell)
npm test
```
