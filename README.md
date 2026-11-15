# Bog King

Browser swamp survivors with deep base progression. Clear zones, raise Swamp Rank, unlock gear/pets/abilities, then push Endless and Hard Mode.

**Look:** CrazyGames-hit cartoon chrome — thick black outlines, bubbly Luckiest Guy titles, saturated teal swamp, chunky lime CTAs (patterns from the CrazyGames vault screenshots: Shell Shockers / Smash Karts / Capybara / .io HUDs).

## Play

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000`.

## Controls

- **Move:** WASD / arrows (joystick on phone)
- **Dash:** Space / Shift
- **Attack:** automatic
- **Pause:** Esc / P

## Progression (built for long sessions)

- **6 zones:** Bog Edge → Deep Mire → Hunter Camp → Sunken Ruins → King's Domain → Endless Bog
- **Swamp Rank** from every run (permanent soft bonuses)
- **5 buildings** (6 levels): Hut, Farm, Totem, Forge, Nest
- **Gear:** Mud Shell / Spit Charm / Bog Boots
- **Pets** via Creature Nest
- **Ability unlock tree** + milestones with slime/rare rewards
- **Hard Mode** after unlocking deeper zones
- **Idle farm slime** between sessions

Run loop: pick zone → fight → spend loot on the next unlock → chase the goal banner.
