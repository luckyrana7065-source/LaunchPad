# LaunchPad Claude bridge

Runs LaunchPad's AI calls through the Claude Agent SDK on your own computer, signed in with your
Claude subscription, in place of the API key. For personal use only.

Setup, how it works, limits and security: [docs/claude-bridge.md](../../docs/claude-bridge.md).

```bash
npm install
BRIDGE_SECRET=<a long random secret> npm start
npm test
```
