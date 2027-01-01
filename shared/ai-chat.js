/* SCS Shared — Единый клиент AI-чата (для editor.html и presentations/slides.html) */
(function (global) {
  function getApiUrl() {
    return (global.SCS_CONFIG && global.SCS_CONFIG.API_URL) || "/api";
  }

  async function ask({ message, context = null, history = [], contextLimit = 20000 }) {
    const trimmed = String(message || "").trim();
    if (!trimmed) throw new Error("Пустое сообщение");

    const fullContext = context ? String(context) : "";
    const wasTruncated = fullContext.length > contextLimit;
    const slicedContext = wasTruncated ? fullContext.slice(0, contextLimit) : fullContext;
    const body = JSON.stringify({
      message: trimmed,
      context: slicedContext || null,
      history: Array.isArray(history) ? history : []
    });

    let res = null;
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 60000) : null;
      try {
        res = await fetch(`${getApiUrl()}/ai/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          ...(controller ? { signal: controller.signal } : {})
        });
      } catch (err) {
        lastErr = err;
        res = null;
      } finally {
        if (timer) clearTimeout(timer);
      }
      if (res) {
        if (res.status < 500 || attempt === 1) break;
      } else if (attempt === 1) {
        break;
      }
      await new Promise(resolve => setTimeout(resolve, 350));
    }
    if (!res) {
      throw new Error(lastErr && lastErr.name === "AbortError"
        ? "AI-сервер не ответил вовремя (таймаут)."
        : `Не удалось подключиться к AI-серверу: ${(lastErr && lastErr.message) || "сеть недоступна"}`);
    }

    const raw = await res.text();
    let data = null;
    try {
      data = raw ? JSON.parse(raw) : null;
    } catch {
      data = null;
    }

    if (!res.ok) {
      const detail = data && (data.detail || data.message);
      const err = new Error(detail || (res.status === 500
        ? "AI-сервер вернул ошибку 500. Проверьте настройки AI-сервиса или попробуйте позже."
        : `Ошибка сервера (${res.status})`));
      err.status = res.status;
      throw err;
    }
    if (!data || typeof data !== "object") {
      throw new Error("Сервер вернул некорректный ответ (не JSON)");
    }

    return {
      reply: data.reply || "Пустой ответ от модели.",
      wasTruncated,
      originalContextLength: fullContext.length
    };
  }

  global.SCSAiChat = {
    getApiUrl,
    ask
  };
})(window);
