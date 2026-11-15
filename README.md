# Bog King

Browser swamp survivors + base builder. Survive waves as a bog monster, pick wild abilities, then spend slime upgrading your settlement.

## Play

Open `index.html`, or:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Then visit `http://127.0.0.1:8000`.

## Controls

- **Move:** WASD / arrow keys (virtual joystick on phone)
- **Dash:** Space / Shift (DASH button on phone)
- **Attack:** automatic slime spit
- **Pause:** Esc / P

## MVP features

- Growing difficulty run + Hunter King boss (~2:00)
- Abilities: mines, poison trail, tongue, armor, flies, greedy slime, size, speed
- Enemies: grubs, hounds, hunters, gunners, bile blobs
- Chests, egg pet event, dash, combos
- Base with 3 buildings and local save

Built for CrazyGames / Yandex Games style browser embedding — single HTML entry, no build step.
