# SCS-frontend

Веб-редактор документов и презентаций с автономным рендерером LaTeX, инженерным калькулятором, построением графиков, таблицами, пресетами и AI-чатом.

## Структура проекта

- `index.html` — входная страница / хаб (документы, презентации, профиль, архив).
- `editor.html`, `editor.css`, `editor.js`, `word-*.js`, `rulers.js`, `ribbon-ux.js` — текстовый редактор (оставлены в корне для сохранения текущих путей и деплоя).
- `config.js` — общая конфигурация приложения (`window.SCS_CONFIG.API_URL`).
- `math-eval.js` — общий безопасный парсер математических выражений (без `eval` / `new Function`).
- `latex.js` — общий автономный локальный рендерер LaTeX.
- `shared/` — общее ядро, подключаемое и в `editor.html`, и в `presentations/slides.html`:
  - `latex.css` — единые стили рендерера LaTeX (`.scs-math*`).
  - `symbols.js` — единая палитра символов LaTeX (`window.SCSSymbols`).
  - `graph.js` — общий рендерер графиков `y = f(x)` на Canvas и конвертер `latexToJsExpr` (`window.SCSGraph`).
  - `ai-chat.js` — единый клиент AI-чата `/ai/chat` (`window.SCSAiChat`).
  - `image.js` — общее сжатие и валидация загружаемых изображений (`window.SCSImage`).
- `modules/` — модули вкладок ленты (`text`, `styles`, `tables`, `lists`, `toc`, `insert`, `calc`, `dev`).
- `presentations/` — модуль редактора презентаций (подключает `../config.js`, `../math-eval.js`, `../latex.js` относительными путями):
  - `slides.html` — точка входа редактора презентаций.
  - `slides.css` — стили холста 16:9, ленты слайдов, тем оформления и печати в PDF.
  - `slides-core.js` — JSON-модель данных (960×540, слои, выделение, Undo/Redo, интеграция с профилем).
  - `slides-canvas.js` — рендер и интерактив (drag-and-drop, ресайз, поворот, магнитные направляющие, формулы, графики, AI-чат).
  - `slides-themes.js` — темы оформления, макеты слайдов и фабрики элементов.
  - `slides-io.js` — экспорт/импорт (`JSON`, `PDF 16:9`, `PPTX` через PptxGenJS, `PNG`).
  - `slides-present.js` — полноэкранный режим показа, переходы, заметки докладчика, лазерная указка и сетка слайдов.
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
