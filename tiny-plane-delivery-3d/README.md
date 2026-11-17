# Tiny Plane Delivery 3D

Аркадный браузерный симулятор доставки на Three.js (ES modules, без сборщика).

## Запуск

Нужен локальный HTTP-сервер (importmap / ES modules):

```bash
cd tiny-plane-delivery-3d
python3 -m http.server 8080
```

Открой `http://localhost:8080`.

## Модули

| Файл | Назначение |
|------|------------|
| `index.html` | Разметка, importmap Three.js CDN |
| `style.css` | HUD, ангар, тач-стик, модалки |
| `main.js` | Цикл игры, доставка, `PlatformSDK` |
| `plane.js` | Физика, модели самолётов, камера, дым |
| `islands.js` | Океан, 5 островов, кольца-бусты |
| `ui.js` | UI, Web Audio, сохранения, онбординг |

## Управление

- **WASD / стрелки** — тангаж и крен
- **Shift** — нитро
- **Пробел** — тормоз / воздух
- **H** — ангар
- **M** — mute
- На телефоне — стик слева и кнопки справа

## Монетизация

Все рекламные и save-вызовы идут через `PlatformSDK` в `main.js` — перед публикацией подключи CrazyGames / Яндекс Игры в одном месте.
