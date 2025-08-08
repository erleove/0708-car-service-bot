# 🚗 Car Service Bot

Telegram-бот для отслеживания технического обслуживания автомобилей.

## Функции

- ✅ Регистрация пользователей и автомобилей
- ✅ Отслеживание пробега
- ✅ Автоматический расчет сроков ТО
- ✅ Напоминания о приближающемся обслуживании
- ✅ Простая обработка естественного языка
- 🔄 Интеграция с GigaChat (в разработке)
- 🔄 Онлайн поиск регламентов ТО (в разработке)

## Быстрый старт

### 1. Установка зависимостей

```bash
npm install
```

### 2. Настройка окружения

Скопируйте `env.example` в `.env` и заполните необходимые переменные:

```bash
cp env.example .env
```

Обязательные переменные:
- `TELEGRAM_BOT_TOKEN` - токен вашего Telegram бота

Для включения распознавания команд через GigaChat:

```
GIGACHAT_CLIENT_ID=...
GIGACHAT_CLIENT_SECRET=...
USE_GIGACHAT_NLP=true
```

Если используете GigaChat в корпоративной сети с кастомным корневым CA, укажите путь к PEM‑бандлу:

```
NODE_EXTRA_CA_CERTS=/absolute/path/to/ca-bundle.pem
```

Важно: Node читает `NODE_EXTRA_CA_CERTS` на старте процесса. В этом проекте для запросов к GigaChat используется собственный HTTPS‑клиент, который читает путь из переменной и подставляет CA вручную, поэтому достаточно задать переменную в `.env`.

### 3. Сборка и запуск

```bash
# Сборка TypeScript
npm run build

# Запуск в production
npm start

# Или запуск в режиме разработки с автоперезагрузкой
npm run dev
```

## API Endpoints

- `GET /health` - Проверка состояния сервера
- `POST /telegram/webhook` - Webhook для Telegram

### Debug endpoints (только в development)

- `GET /debug/user/:telegramId` - Информация о пользователе
- `POST /debug/recalc/:vehicleId` - Пересчет ТО для автомобиля

## Команды бота

- `/start` - Начать работу с ботом
- `/car` - Добавить автомобиль
- `/mileage` - Обновить пробег
- `/plan` - Посмотреть план ТО
- `/help` - Справка

## Структура проекта

```
src/
├── bot/           # Telegram bot logic
├── database/      # Database operations
├── services/      # Business logic
├── types/         # TypeScript types
└── utils/         # Utility functions
```

## База данных

Проект использует SQLite для хранения данных:
- Пользователи и автомобили
- Регламенты обслуживания
- История выполненных работ
- Напоминания

## Webhook vs Polling

По умолчанию бот работает в режиме polling. Для production рекомендуется использовать webhook:

```env
TELEGRAM_WEBHOOK_URL=https://yourdomain.com
TELEGRAM_WEBHOOK_SECRET=your_secret_token
```

## Разработка

### Добавление новых команд

1. Добавьте обработчик в `src/bot/index.ts`
2. При необходимости добавьте новые типы в `src/types/`
3. Реализуйте бизнес-логику в `src/services/`

### Расширение регламентов ТО

Регламенты хранятся в `src/services/scheduleGenerator.ts`. Вы можете:
- Добавить новые марки автомобилей
- Изменить интервалы обслуживания
- Добавить новые виды работ

## Лицензия

MIT