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

    const res = await fetch(`${getApiUrl()}/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: trimmed,
        context: slicedContext || null,
        history: Array.isArray(history) ? history : []
      })
    });

    const raw = await res.text();
    let data = null;
    try {
      data = raw ? JSON.parse(raw) : null;
    } catch {
      data = null;
    }

    if (!res.ok) {
      throw new Error((data && data.detail) || `Ошибка сервера (${res.status})`);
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
