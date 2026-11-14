# Magic-Tale Cardboard Trees (HQ)

Stage-prop trees for Unreal: **painted storybook fronts**, **kraft cardboard backs**, **corrugated edges**, layered cutouts, and a painted cardboard backdrop.

## What’s improved
- Silhouette-aware painted textures (leaves, bark grain, ink outlines, magic speckles)
- Layered canopy depth (main + accent plate)
- Corrugated flute mapping on cardboard edges
- Kraft “STAGE PROP” backs
- Higher-res renders + Filmic look

## Variants
| # | ID | Name |
|---|----|------|
| 1 | `01_storybook_oak` | Storybook Oak |
| 2 | `02_crooked_willow` | Crooked Moon Willow |
| 3 | `03_candy_heart` | Candy Heart Tree |
| 4 | `04_tiered_pine` | Tiered Enchanted Pine |
| 5 | `05_moonlit_birch` | Moonlit Birch |
| 6 | `06_mushroom_canopy` | Mushroom Canopy Tree |
| 7 | `07_starleaf` | Starleaf Wonder |
| 8 | `08_twisted_path` | Twisted Path Tree |

Previews: `renders/` · Catalog: [CATALOG.md](CATALOG.md)

## Unreal import
Use `exports/fbx/<id>_full.fbx` (or `_tree_only` / `_backdrop_only`). Matching `.glb` + `.blend` included. Textures live in `textures/`.

## Regenerate
```bash
python3 cardboard_trees/scripts/paint_textures.py
blender --background --python cardboard_trees/scripts/build_hq_cardboard_trees.py
```
