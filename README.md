# Container Auction & Unbox 3D

Браузерный прототип симулятора открытия контейнеров и склада на **чистом ES6+** и **Three.js** (CDN importmap, без сборщиков).

## Запуск

```bash
python3 -m http.server 8765
```

Откройте `http://127.0.0.1:8765/`.

## Модули

| Файл | Назначение |
|------|------------|
| `index.html` | Разметка HUD, модалки, importmap |
| `style.css` | Казуальный UI, адаптив, motion |
| `main.js` | Сцена ангара, экономика, цикл, сейв |
| `items.js` | 35 процедурных предметов + редкости |
| `animations.js` | Двери, shake, частицы, tweens |
| `ui.js` | HUD, колесо, звук, онбординг |
| `platform.js` | **PlatformSDK** — реклама и сейвы |

## Площадки

Перед публикацией на CrazyGames / Яндекс Игры замените реализации в `platform.js` (`showRewarded`, `showInterstitial`, `save`/`load`).
