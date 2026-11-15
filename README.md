# Night Shift Mini Market

HTML5 night convenience-store arcade for CrazyGames-style play: restock shelves, serve night customers, upgrade the shop.

## Play

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000` → **PLAY**.

**Controls:** WASD / click to move · Shift to dash · walk into boxes, shelves, and the register · keys `1–4` buy upgrades.

## Remake notes (from CrazyGames vault screenshots)

Pulled visual/UI patterns from `CrazyGames-part-01..04.zip` screenshots:

- **Supermarket Simulator** — floating `SHOP LVL` bar + green `$` + clock, centered `OBJECTIVE` plaque, 1-click PLAY card
- **Steal Eggs** — yellow floor chevrons to the next goal, floating WASD hint, striped stall awnings, chunky outlined characters
- **Capybara / Slice Master** — big readable Luckiest Guy type, bright saturated playfield vs dark chrome

CrazyGames SDK is optional; offline play skips ads and still grants rewards.
