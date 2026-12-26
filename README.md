# The Velvet Club — Private Two-Player Online Casino

A luxury two-player online casino featuring **European Roulette**, **Baccarat (Punto Banco)**, and **Blackjack**, hosted by **Arthur the Croupier** — an interactive dealer bot who narrates every hand, explains each game when you sit down, and answers questions about rules, odds, and strategy.

## Key Features
- **Two-Player Online Tables**: Create a private room with a 6-character code or invite link and play live with a friend.
- **Any Starting Cash ("Infinite" BigInt Support)**: Start with `$10k`, `$100k`, `$1B`, or any arbitrary custom number (e.g. `500000000000` or `100t`).
- **Persistent Bankroll Across Games**: Leave Roulette with `$5k` and `$15k`, and you start Baccarat or Blackjack with `$5k` and `$15k`.
- **Zero-Lock Cash Reset Rule**: Cash reset stays **locked** while both players have cash `> $0`. As soon as at least one player hits `$0`, **Reset Cash** unlocks so you can reset both seats to any new amount.
- **Arthur (Croupier Bot)**: Automatically explains each game when selected, guides every phase, and answers questions in real time.

## Quick Start

```bash
npm install
npm start
```

Open `http://localhost:3000` in your browser.

### Playing Online With a Friend
Because both the web UI and WebSocket run on a single port (`3000`), you can share it online in seconds:
1. **Cloudflare Quick Tunnel (free, no signup):**
   ```bash
   npx cloudflared tunnel --url http://localhost:3000
   ```
   Copy the generated `https://...trycloudflare.com` link and send it to your friend (or use the **Invite** button in the top bar).
2. **Or deploy** directly to Render, Railway, or Fly.io (`npm start`).
