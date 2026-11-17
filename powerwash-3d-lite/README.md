# PowerWash 3D Lite

Браузерный прототип медитативной 3D-мойки на **ES6 modules + Three.js (CDN importmap)**, без сборщиков.

## Запуск

```bash
cd powerwash-3d-lite
python3 -m http.server 8765
# открыть http://127.0.0.1:8765/
```

Нужен статичный HTTP-сервер (модули не работают с `file://`).

## Файлы

| Файл | Назначение |
|------|------------|
| `index.html` | Разметка, importmap Three.js |
| `style.css` | HUD / магазин / адаптив |
| `main.js` | Сцена, ввод, цикл, камера |
| `objects.js` | 5 лоу-поли объектов |
| `wash.js` | Canvas-грязь, raycast, частицы |
| `ui.js` | UI, звук, сейвы, `PlatformSDK` |

## Управление

- ЛКМ / кнопка 💦 — струя
- ПКМ / Shift+ЛКМ — орбита камеры
- Магазин — радиус, напор, пена
- 🎬 кнопки — rewarded-заглушки (Turbo / дочистка)

## Публикация

Подключите CrazyGames / Яндекс Игры в объекте `PlatformSDK` внутри `ui.js` (`showRewarded`, `showInterstitial`, `save`/`load`).
