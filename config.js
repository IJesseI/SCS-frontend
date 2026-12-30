/* Конфигурация приложения SCS-frontend */
window.SCS_CONFIG = Object.assign(
  {
    // Рекомендуется использовать HTTPS на продакшене (чтобы избежать mixed content и шифровать трафик)
    API_URL: "/api"
  },
  window.SCS_CONFIG || {}
);
