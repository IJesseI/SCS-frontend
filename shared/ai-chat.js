/* SCS Shared — Единый клиент AI-чата (для editor.html и presentations/slides.html) */
(function (global) {
  function getApiUrl() {
    return (global.SCS_CONFIG && global.SCS_CONFIG.API_URL) || "http://aeagbohztksdqiqzuzrpsp3a.147.45.75.150.sslip.io";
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

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || `Ошибка сервера (${res.status})`);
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
