import { Telegraf, Context } from 'telegraf';
import { message } from 'telegraf/filters';
import {
  createUser,
  getUserByTelegramId,
  getVehiclesByUserId,
  createVehicle,
  updateVehicleOdometer,
  getServiceItemsByVehicleId,
  createServiceRecord,
  updateServiceItem,
  getVehicleState,
  getServiceRecordsByVehicleId,
  getRemindersByVehicleId
} from '../database';
import { calculateAllNextDue, formatMaintenanceMessage, updateReminders } from '../services/maintenanceCalculator';
import { parseUserMessage } from '../services/nlpProcessor';
import { generateServiceSchedule, createServiceItemsFromSchedule } from '../services/scheduleGenerator';

interface BotContext extends Context {
  session?: {
    step?: string;
    data?: any;
  };
}

const bot = new Telegraf<BotContext>(process.env.TELEGRAM_BOT_TOKEN as string);

// Simple in-memory session storage (for MVP)
const sessions: Map<number, any> = new Map();

const getSession = (userId: number) => {
  if (!sessions.has(userId)) {
    sessions.set(userId, {});
  }
  return sessions.get(userId);
};

const setSessionStep = (userId: number, step: string, data?: any) => {
  const session = getSession(userId);
  session.step = step;
  if (data) session.data = data;
};

const clearSession = (userId: number) => {
  sessions.delete(userId);
};

// Start command
bot.start(async (ctx) => {
  const telegramId = ctx.from?.id;
  if (!telegramId) return;

  const existingUser = getUserByTelegramId(telegramId);
  if (existingUser) {
    await ctx.reply(
      `Добро пожаловать обратно, ${existingUser.name}! 👋\n\n` +
      'Используйте /help для списка команд.'
    );
    return;
  }

  await ctx.reply(
    'Добро пожаловать в бот обслуживания автомобиля! 🚗\n\n' +
    'Как вас зовут?'
  );
  setSessionStep(telegramId, 'waiting_name');
});

// Help command
bot.help(async (ctx) => {
  const helpText = `
🔧 Команды бота обслуживания автомобиля:

/start - Начать работу с ботом
/car - Добавить автомобиль
/mileage - Обновить пробег
/plan - Посмотреть план ТО
/stats - Статистика и история обслуживания
/help - Показать эту справку

📝 Вы также можете писать естественным языком:
• "Создай регламент" - создать стандартный регламент ТО
• "Мой пробег 123456" - обновить текущий пробег
• "Заменил масло на 120000 км" - записать выполненную работу
• "Измени интервал замены масла на 7000 км" - изменить интервал обслуживания
  `;
  
  await ctx.reply(helpText);
});

// Car command
bot.command('car', async (ctx) => {
  const telegramId = ctx.from?.id;
  if (!telegramId) return;

  const user = getUserByTelegramId(telegramId);
  if (!user) {
    await ctx.reply('Сначала выполните команду /start');
    return;
  }

  const vehicles = getVehiclesByUserId(user.id);
  if (vehicles.length > 0) {
    const vehiclesList = vehicles.map((v, i) => 
      `${i + 1}. ${v.make} ${v.model} ${v.year}г.`
    ).join('\n');
    
    await ctx.reply(
      `Ваши автомобили:\n${vehiclesList}\n\n` +
      'Чтобы добавить новый автомобиль, напишите марку, модель и год.'
    );
  } else {
    await ctx.reply('У вас пока нет добавленных автомобилей.\nНапишите марку, модель и год вашего автомобиля:');
  }
  
  setSessionStep(telegramId, 'waiting_car_info');
});

// Mileage command
bot.command('mileage', async (ctx) => {
  const telegramId = ctx.from?.id;
  if (!telegramId) return;

  const user = getUserByTelegramId(telegramId);
  if (!user) {
    await ctx.reply('Сначала выполните команду /start');
    return;
  }

  const vehicles = getVehiclesByUserId(user.id);
  if (vehicles.length === 0) {
    await ctx.reply('Сначала добавьте автомобиль командой /car');
    return;
  }

  await ctx.reply('Напишите текущий пробег вашего автомобиля:');
  setSessionStep(telegramId, 'waiting_mileage', { vehicleId: vehicles[0].id });
});

// Plan command
bot.command('plan', async (ctx) => {
  const telegramId = ctx.from?.id;
  if (!telegramId) return;

  const user = getUserByTelegramId(telegramId);
  if (!user) {
    await ctx.reply('Сначала выполните команду /start');
    return;
  }

  const vehicles = getVehiclesByUserId(user.id);
  if (vehicles.length === 0) {
    await ctx.reply('Сначала добавьте автомобиль командой /car');
    return;
  }

  const vehicle = vehicles[0];
  const serviceItems = getServiceItemsByVehicleId(vehicle.id);
  
  if (serviceItems.length === 0) {
    await ctx.reply(
      'Для вашего автомобиля пока не настроен регламент ТО.\n' +
      'Напишите "создай регламент" для автоматического создания.'
    );
    return;
  }

  const calculations = calculateAllNextDue(vehicle.id);
  const message = formatMaintenanceMessage(calculations);
  
  await ctx.reply(message);
});

// Stats command
bot.command('stats', async (ctx) => {
  const telegramId = ctx.from?.id;
  if (!telegramId) return;

  const user = getUserByTelegramId(telegramId);
  if (!user) {
    await ctx.reply('Сначала выполните команду /start');
    return;
  }

  const vehicles = getVehiclesByUserId(user.id);
  if (vehicles.length === 0) {
    await ctx.reply('Сначала добавьте автомобиль командой /car');
    return;
  }

  const vehicle = vehicles[0];
  const vehicleState = getVehicleState(vehicle.id);
  const serviceRecords = getServiceRecordsByVehicleId(vehicle.id);
  const reminders = getRemindersByVehicleId(vehicle.id);
  const serviceItems = getServiceItemsByVehicleId(vehicle.id);

  let statsMessage = `📊 Статистика: ${vehicle.make} ${vehicle.model} ${vehicle.year}г.\n\n`;
  
  // Current mileage
  if (vehicleState) {
    const lastUpdate = new Date(vehicleState.last_odometer_update_at).toLocaleDateString('ru-RU');
    statsMessage += `🏁 Текущий пробег: ${vehicleState.current_odometer.toLocaleString()} км\n`;
    statsMessage += `📅 Обновлен: ${lastUpdate}\n\n`;
  }

  // Service records
  if (serviceRecords.length > 0) {
    statsMessage += `🔧 Выполненные работы (${serviceRecords.length}):\n`;
    serviceRecords.slice(0, 5).forEach((record, index) => {
      const serviceItem = serviceItems.find(item => item.id === record.service_item_id);
      const date = new Date(record.service_date).toLocaleDateString('ru-RU');
      statsMessage += `${index + 1}. ${serviceItem?.name || 'Неизвестная работа'}\n`;
      statsMessage += `   На ${record.odometer_at_service.toLocaleString()} км, ${date}\n`;
    });
    if (serviceRecords.length > 5) {
      statsMessage += `   ... и еще ${serviceRecords.length - 5} записей\n`;
    }
    statsMessage += '\n';
  }

  // Active reminders
  const activeReminders = reminders.filter(r => r.status === 'active');
  if (activeReminders.length > 0) {
    statsMessage += `🔔 Активные напоминания: ${activeReminders.length}\n\n`;
  }

  // Service items count
  if (serviceItems.length > 0) {
    statsMessage += `📋 Пунктов в регламенте: ${serviceItems.length}`;
  } else {
    statsMessage += `❌ Регламент ТО не создан. Напишите "создай регламент"`;
  }

  await ctx.reply(statsMessage);
});

// Handle text messages
bot.on(message('text'), async (ctx) => {
  const telegramId = ctx.from?.id;
  const text = ctx.message.text;
  
  if (!telegramId) return;

  const session = getSession(telegramId);
  const user = getUserByTelegramId(telegramId);

  // Handle session-based flows
  if (session.step === 'waiting_name') {
    try {
      const newUser = createUser(telegramId, text);
      await ctx.reply(
        `Приятно познакомиться, ${newUser.name}! 😊\n\n` +
        'Теперь давайте добавим ваш автомобиль. Напишите марку, модель и год:'
      );
      setSessionStep(telegramId, 'waiting_car_info');
    } catch (error) {
      await ctx.reply('Произошла ошибка при создании пользователя. Попробуйте еще раз.');
    }
    return;
  }

  if (session.step === 'waiting_car_info') {
    const carInfo = parseCarInfo(text);
    if (!carInfo) {
      await ctx.reply('Не удалось распознать информацию об автомобиле. Попробуйте написать в формате: "Toyota Camry 2015"');
      return;
    }

    try {
      const vehicle = createVehicle(user!.id, carInfo.make, carInfo.model, carInfo.year);
      await ctx.reply(
        `Автомобиль ${vehicle.make} ${vehicle.model} ${vehicle.year}г. добавлен! 🚗\n\n` +
        'Для расчета ближайшего ТО укажите текущий пробег:'
      );
      setSessionStep(telegramId, 'waiting_mileage', { vehicleId: vehicle.id });
    } catch (error) {
      await ctx.reply('Произошла ошибка при добавлении автомобиля. Попробуйте еще раз.');
    }
    return;
  }

  if (session.step === 'waiting_mileage') {
    const mileage = parseMileage(text);
    if (!mileage) {
      await ctx.reply('Не удалось распознать пробег. Напишите число, например: "123456"');
      return;
    }

    try {
      updateVehicleOdometer(session.data.vehicleId, mileage);
      updateReminders(session.data.vehicleId);
      
      const calculations = calculateAllNextDue(session.data.vehicleId);
      const message = formatMaintenanceMessage(calculations);
      
      await ctx.reply(
        `Пробег обновлен: ${mileage.toLocaleString()} км ✅\n\n${message}`
      );
      clearSession(telegramId);
    } catch (error) {
      await ctx.reply('Произошла ошибка при обновлении пробега. Попробуйте еще раз.');
    }
    return;
  }

  // Handle natural language commands
  if (user) {
    // Quick path: generate schedule on explicit phrase
    if (/^создай\s+регламент/i.test(text)) {
      const vehicles = getVehiclesByUserId(user.id);
      if (vehicles.length === 0) {
        await ctx.reply('Сначала добавьте автомобиль командой /car');
        return;
      }
      const vehicle = vehicles[0];
      const schedule = await generateServiceSchedule(vehicle.make, vehicle.model, vehicle.year);
      await createServiceItemsFromSchedule(vehicle.id, schedule);
      await ctx.reply('Регламент ТО создан ✅');
      const calculations = calculateAllNextDue(vehicle.id);
      await ctx.reply(formatMaintenanceMessage(calculations));
      return;
    }

    try {
      const intent = await parseUserMessage(text);
      console.log(intent);
      await handleNaturalLanguageIntent(ctx, intent, user);
    } catch (error) {
      await ctx.reply(
        'Не удалось обработать ваше сообщение. Используйте /help для списка команд.'
      );
    }
  } else {
    await ctx.reply('Сначала выполните команду /start');
  }
});

// Helper functions
const parseCarInfo = (text: string) => {
  const parts = text.trim().split(/\s+/);
  if (parts.length < 3) return null;
  
  const year = parseInt(parts[parts.length - 1]);
  if (isNaN(year) || year < 1980 || year > new Date().getFullYear() + 1) return null;
  
  const make = parts[0];
  const model = parts.slice(1, -1).join(' ');
  
  return { make, model, year };
};

const parseMileage = (text: string): number | null => {
  const match = text.match(/\d+/);
  if (!match) return null;
  
  const mileage = parseInt(match[0]);
  return (mileage >= 0 && mileage <= 2000000) ? mileage : null;
};

const handleNaturalLanguageIntent = async (ctx: BotContext, intent: any, user: any) => {
  const vehicles = getVehiclesByUserId(user.id);
  if (vehicles.length === 0) {
    await ctx.reply('Сначала добавьте автомобиль командой /car');
    return;
  }
  const vehicle = vehicles[0];

  if (intent.type === 'update_mileage') {
    const mileage = intent.entities?.mileage;
    if (!mileage) {
      await ctx.reply('Укажите пробег числом, например: 221345');
      return;
    }
    updateVehicleOdometer(vehicle.id, mileage);
    updateReminders(vehicle.id);
    const calculations = calculateAllNextDue(vehicle.id);
    await ctx.reply(`Пробег обновлен: ${mileage.toLocaleString()} км ✅`);
    await ctx.reply(formatMaintenanceMessage(calculations));
    return;
  }

  if (intent.type === 'record_service') {
    const serviceType: string | undefined = intent.entities?.serviceType;
    let mileage: number | undefined = intent.entities?.mileage;
    if (!mileage) {
      const state = getVehicleState(vehicle.id);
      mileage = state?.current_odometer;
    }
    if (!serviceType) {
      await ctx.reply('Какую работу вы выполнили? Например: масло, воздушный фильтр, свечи.');
      return;
    }
    if (mileage == null) {
      await ctx.reply('Укажите пробег при выполнении работы.');
      return;
    }

    const items = getServiceItemsByVehicleId(vehicle.id);
    const item = findServiceItem(items, serviceType);

    if (!item) {
      // Создадим пункт без интервалов и запишем выполнение
      const name = normalizeServiceName(serviceType);
      const created = (await import('../database')).createServiceItem(vehicle.id, name);
      createServiceRecord(vehicle.id, created.id, mileage, new Date().toISOString());
    } else {
      createServiceRecord(vehicle.id, item.id, mileage, new Date().toISOString());
    }
    updateReminders(vehicle.id);
    await ctx.reply('Записал выполненную работу ✅');
    const calculations = calculateAllNextDue(vehicle.id);
    await ctx.reply(formatMaintenanceMessage(calculations));
    return;
  }

  if (intent.type === 'modify_interval') {
    const serviceType: string | undefined = intent.entities?.serviceType;
    const intervalValue: number | undefined = intent.entities?.intervalValue;
    const intervalUnit: 'km' | 'days' | undefined = intent.entities?.intervalUnit;
    if (!serviceType || !intervalValue || !intervalUnit) {
      await ctx.reply('Нужно указать работу и новый интервал, например: "измени интервал замены масла на 7000 км"');
      return;
    }

    const items = getServiceItemsByVehicleId(vehicle.id);
    const item = findServiceItem(items, serviceType);
    if (!item) {
      await ctx.reply('Такой пункт регламента не найден. Сначала создайте регламент или добавьте пункт.');
      return;
    }

    const newKm = intervalUnit === 'km' ? intervalValue : item.interval_km;
    const newDays = intervalUnit === 'days' ? intervalValue : item.interval_days;
    const notes = item.notes;
    updateServiceItem(item.id, newKm, newDays, notes);
    updateReminders(vehicle.id);
    await ctx.reply('Интервал обновлен ✅');
    const calculations = calculateAllNextDue(vehicle.id);
    await ctx.reply(formatMaintenanceMessage(calculations));
    return;
  }

  if (intent.type === 'show_plan') {
    const calculations = calculateAllNextDue(vehicle.id);
    await ctx.reply(formatMaintenanceMessage(calculations));
    return;
  }

  await ctx.reply('Не понял запрос. Используйте /help для примеров.');
};

const findServiceItem = (items: ReturnType<typeof getServiceItemsByVehicleId>, keyword: string) => {
  const k = keyword.toLowerCase();
  return items.find(i => i.name.toLowerCase().includes(k));
};

const normalizeServiceName = (name: string) => {
  const s = name.trim();
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
};

export { bot };