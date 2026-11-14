# Magic-Tale Cardboard Trees

Stage-prop trees for an Unreal game jam: **painted fairy-tale front**, **kraft cardboard back + corrugated edges**, plus a **cardboard backdrop** with a simple sky/ground wash.

## Pick one (or a few)

| # | ID | Name | Vibe |
|---|----|------|------|
| 1 | `01_storybook_oak` | Storybook Oak | Classic round canopy, warm greens |
| 2 | `02_crooked_willow` | Crooked Moon Willow | Leaning, teal, slightly spooky |
| 3 | `03_candy_heart` | Candy Heart Tree | Heart canopy, rosy pink |
| 4 | `04_tiered_pine` | Tiered Enchanted Pine | Stacked cardboard pine tiers |
| 5 | `05_moonlit_birch` | Moonlit Birch | Tall pale trunk, silver-mint leaves |
| 6 | `06_mushroom_canopy` | Mushroom Canopy Tree | Wide toadstool crown |
| 7 | `07_starleaf` | Starleaf Wonder | Star canopy, golden-green |
| 8 | `08_twisted_path` | Twisted Path Tree | Zig-zag trunk, lopsided canopy |

Previews: `renders/<id>_front.png`, `_back.png`, `_threequarter.png`  
Full gallery notes: [CATALOG.md](CATALOG.md)

## Unreal import

1. Import `exports/fbx/<id>_full.fbx` (tree + backdrop), or `*_tree_only.fbx` / `*_backdrop_only.fbx`.
2. FBX axis: forward `-Y`, up `Z` (as exported).
3. Materials come across as slots (`LeafPaint` / `BarkPaint` / `Cardboard` / `BackdropPaint`) — rebuild as Unreal materials if you want Lumen-friendly versions.
4. Optional: same meshes as `.glb` under `exports/glb/`.

## Regenerate

```bash
blender --background --python cardboard_trees/scripts/build_magic_cardboard_trees.py
```

Source `.blend` files are in `blend/`.
