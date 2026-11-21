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
| `index.html` / `style.css` | Оболочка, HUD, меню, квесты, пауза |
| `main.js` | Арена, игрок, цикл, FX, камера, ивенты |
| `weapons.js` | 12+ видов оружия + ящики |
| `enemies.js` | 10 типов врагов и волны |
| `ui.js` | HUD, перки, онбординг, daily, квесты |
| `meta.js` | Мета-уровни, анлоки, цепочка квестов, EventDirector |
| `platform.js` | **PlatformSDK** — ads / saves |
| `audio.js` | Web Audio SFX + mute |

## Мета и контент

- Мета-уровни с анлоком тиров оружия / районов
- 16 последовательных live-квестов (claim / x2 AD)
- Случайные ивенты каждые 45–60с: золотая лихорадка, золотой ящик, элитный рейдер
- Пауза (Esc), качество графики Low/High

## Монетизация

Все вызовы рекламы и сохранений — через `PlatformSDK` в `platform.js`.
