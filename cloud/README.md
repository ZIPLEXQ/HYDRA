# Облачные комнаты Player's Grimoire

Сервер комнат на Cloudflare Workers + Durable Objects (бесплатный тариф). Протокол тот же, что у `tools/room-server.js`.

Выкладка (один раз, нужен бесплатный аккаунт Cloudflare):

    cd C:\DND\PlayersGrimoire\cloud
    npm install
    npx wrangler login      # откроется браузер, войти в Cloudflare
    npx wrangler deploy     # выведет адрес https://pg-rooms.<имя>.workers.dev

Адрес вписать в `RM_CLOUD` в `js/room.js`.
