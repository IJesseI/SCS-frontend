/* SCS Shared — Единое сжатие и конвертация изображений в JPEG dataURL (лимит 5 МБ, защита localStorage) */
(function (global) {
  function convertImageFileToJpegDataUrl(file, quality = 0.86, maxDim = 1600) {
    const MAX_BYTES = 5 * 1024 * 1024;
    if (!file || file.size > MAX_BYTES) {
      return Promise.reject(new Error("Файл слишком большой (максимум 5 МБ)"));
    }
    const type = (file.type || "").toLowerCase();
    const isJpeg = type === "image/jpeg" || /\.jpe?g$/i.test(file.name || "");
    const isSupported =
      isJpeg ||
      type === "image/png" ||
      type === "image/webp" ||
      type === "image/gif" ||
      /\.(png|webp|gif)$/i.test(file.name || "");
    if (!isSupported) {
      return Promise.reject(new Error("Поддерживаются только изображения JPEG, PNG, WebP и GIF"));
    }

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Не удалось прочитать файл изображения"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Не удалось декодировать изображение"));
        img.onload = () => {
          const origW = img.naturalWidth || img.width || 1;
          const origH = img.naturalHeight || img.height || 1;
          // Маленький JPEG не перекодируем без необходимости
          if (isJpeg && origW <= maxDim && origH <= maxDim && file.size <= 450 * 1024) {
            resolve(reader.result);
            return;
          }
          const scale = Math.min(1, maxDim / Math.max(origW, origH));
          const w = Math.max(1, Math.round(origW * scale));
          const h = Math.max(1, Math.round(origH * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  global.SCSImage = { convertImageFileToJpegDataUrl };
  global.convertImageFileToJpegDataUrl = convertImageFileToJpegDataUrl;
})(window);
