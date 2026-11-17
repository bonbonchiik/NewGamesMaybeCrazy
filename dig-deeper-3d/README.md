# Dig Deeper 3D

Браузерный 3D-симулятор шахты (ES6 modules + Three.js CDN, без сборщиков).

## Запуск

Нужен любой статический сервер (модули не работают через `file://`):

```bash
cd dig-deeper-3d
python3 -m http.server 8080
```

Откройте `http://localhost:8080`.

## Управление

| Действие | Desktop | Mobile |
|----------|---------|--------|
| Ходьба | WASD / стрелки | Левый стик |
| Копать | ЛКМ / F | Кнопка ⛏ |
| Джетпак | Пробел | Кнопка ↑ |
| Плавильня | E / кнопка | Кнопка «Плавильня» |
| Телепорт | Кнопка «База» | То же |

## Монетизация

Все рекламные и save-вызовы идут через `platform_sdk.js` (`PlatformSDK`).  
Перед публикацией на CrazyGames / Яндекс Игры подключите официальный SDK в `init`, `showRewarded`, `showInterstitial`.

## Файлы

- `index.html` / `style.css` — оболочка и UI
- `main.js` — сцена, цикл, свет, туман
- `voxel_world.js` — InstancedMesh-шахта
- `player.js` — игрок, копание, камера, джетпак
- `ui.js` — HUD, магазин, онбординг, daily/offline
- `audio.js` — Web Audio синтезатор
- `platform_sdk.js` — сохранения и реклама
