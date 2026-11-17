# LowPoly Horde Arena

Браузерный twin-stick / top-down 3D-шутер на чистом ES6 + Three.js (CDN importmap, без сборщиков).

## Запуск

```bash
cd lowpoly-horde-arena
python3 -m http.server 8765
# открыть http://127.0.0.1:8765/
```

## Модули

| Файл | Назначение |
|------|------------|
| `index.html` / `style.css` | Оболочка, HUD, оверлеи |
| `main.js` | Арена, игрок, цикл, FX, камера |
| `weapons.js` | 5 видов оружия + ящики |
| `enemies.js` | Волны и 4 типа врагов |
| `ui.js` | HUD, перки, онбординг, daily |
| `platform.js` | **PlatformSDK** — ads / saves |
| `audio.js` | Web Audio SFX + mute |

## Монетизация

Все вызовы рекламы и сохранений — через `PlatformSDK` в `platform.js`.  
Перед публикацией подключите CrazyGames SDK или YaGames в `PlatformSDK.init()`.
