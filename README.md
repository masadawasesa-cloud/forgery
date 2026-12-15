# FORGERY — Spot the Difference at the Auction House

[![Competition](https://make.fun/badge/best-spot-the-difference-game-20261215-0400.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)
[![Rank](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/masadawasesa-cloud/forgery/rank.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)
[![Reward](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/masadawasesa-cloud/forgery/reward.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)

Three lots. One forger. Circle every slip before the gavel falls.

You are the appraiser at an evening sale. Each suspect canvas hangs beside
its archive plate — and on every canvas, the forger has quietly repainted a
handful of details. A canary turned blue. Red sails turned blue. A crescent
moon facing the wrong way. Find them all, in red pencil, against the clock.

## The three cases

- **Case I · The Alchemist's Study** (Lot 14, Delft School, c. 1663) — a
  candlelit study: canary, tulips, skull, globe, hourglass, ginger cat.
  7 slips, 2:00 on the clock. The curator circles the first one for you.
- **Case II · Harbour at Noon** (Lot 27, Riviera School, 1891) — sails,
  shutters, lemons, a bell tower that lost its clock. 7 slips, 1:50.
- **Case III · Lantern Night on the Canal** (Lot 41, Edo Revival, 1924) —
  a thousand lanterns to hide in. 8 slips, 1:40. The star lot.

Every run draws its slips at random from a larger pool, so no two evenings
sell the same forgery twice.

## How it plays

- **Click either painting.** A hand-drawn red-pencil loop with a Roman tag
  appears on **both** panels, and the appraiser's ledger fills in what the
  forger did: *"The ginger cat became a grey cat."*
- **The counter is the argument:** slips left, pips, found-of, the gavel
  clock with its bar, score and personal best — all on screen, all the time.
- **Chain your finds.** Finds within 7 seconds of each other raise a combo
  multiplier (×1, ×1.5, ×2, ×2.5 on +100 a slip). A wild guess costs
  4 seconds and 25 points; three in a row and the auctioneer steadies
  your hand for a moment.
- **Tools of the trade:** a 2.6× loupe that magnifies both canvases at once
  (L), a UV lamp that glows violet around fresh varnish (H, twice a case,
  −60 points), and a ghost cursor mirrored on the opposite panel.
- **Verdict per case:** a stamped *Forgery proven* — or *Sold to the
  forger*, with the slips you missed pencilled in grey. Stars for accuracy,
  speed and unaided eyes. The closing dossier names your appraisal title,
  from Junior Clerk to Master Authenticator — or, with nine stars,
  **The Unforgeable Eye**.

## How the forgery works

The two paintings are the same image. At load, each slip is applied to the
suspect canvas as a permanent, deterministic edit of its pixels: a hue
recolour restricted to a colour band (only the red things turn gold), or a
mirrored copy patch (the portrait sitter faces the other way), always inside
a feathered ellipse so no seam shows. Nothing differs except where the
forger touched it — which is exactly what makes it fair.

## Run it

```
node serve.ts          # then open http://localhost:8080
```

Plain static files under `game/` — no libraries, no network requests, fonts
vendored, sound synthesised with WebAudio. `node main.ts` packages the entry
and writes the dossier.

## Structure

- `game/src/cases.js` — the three case files: paintings, slip pools, notes
- `game/src/forge.js` — the forging engine: feathered hue/copy pixel edits
- `game/src/audio.js` — auction-house sound, synthesised, no audio files
- `game/src/game.js` — state, input, marks, scoring, verdicts, dossier
- `game/style.css` — the saleroom wall, gilt frames, red pencil
