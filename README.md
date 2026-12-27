# SCS-frontend

Веб-редактор документов с автономным рендерером LaTeX, инженерным калькулятором, построением графиков, таблицами, пресетами и AI-чатом.

## Структура проекта

- `index.html` — входная страница.
- `editor.html`, `editor.css`, `editor.js` — основной интерфейс и логика редактора.
- `config.js` — конфигурация приложения (`window.SCS_CONFIG.API_URL`).
- `math-eval.js` — безопасный парсер математических выражений (без `eval` / `new Function`).
- `latex.js` — автономный локальный рендерер LaTeX.
- `modules/` — модули вкладок ленты (`text`, `styles`, `tables`, `lists`, `toc`, `insert`, `calc`, `dev`).
- `Dockerfile` — сборка статического образа на базе `nginx:alpine`.

## Конфигурация API

Адрес бэкенда задаётся в `config.js`:

```js
window.SCS_CONFIG = {
  API_URL: "https://your-api-domain.example"
};
```

> На продакшене рекомендуется использовать `https://`.

## Запуск

### Локально через Docker
```bash
docker build -t scs-frontend .
docker run --rm -p 8080:80 scs-frontend
```
После запуска откройте `http://localhost:8080`.
