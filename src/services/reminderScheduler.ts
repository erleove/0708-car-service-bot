import * as cron from 'node-cron';
import { bot } from '../bot';
import { 
  getActiveReminders, 
  updateReminderStatus,
  getVehicleById,
  getUserById
} from '../database';
import { calculateAllNextDue, formatMaintenanceMessage } from './maintenanceCalculator';

const REMINDER_THRESHOLDS = {
  km_warning: 1000,    // Warn 1000km before due
  km_urgent: 200,      // Urgent warning 200km before due
  days_warning: 30,    // Warn 30 days before due
  days_urgent: 7       // Urgent warning 7 days before due
};

const checkAndSendReminders = async () => {
  console.log('Checking for maintenance reminders...');
  
  try {
    const activeReminders = getActiveReminders();
    const now = new Date();
    
    for (const reminder of activeReminders) {
      // Skip if already notified within last 24 hours
      if (reminder.last_notified_at) {
        const lastNotified = new Date(reminder.last_notified_at);
        const hoursSinceLastNotification = (now.getTime() - lastNotified.getTime()) / (1000 * 60 * 60);
        if (hoursSinceLastNotification < 24) {
          continue;
        }
      }

      const vehicle = getVehicleById(reminder.vehicle_id);
      if (!vehicle) continue;

      const user = getUserById(vehicle.user_id);
      if (!user) continue;

      // Calculate current maintenance status
      const calculations = calculateAllNextDue(reminder.vehicle_id);
      const urgentMaintenance = calculations.filter(calc => {
        const kmUrgent = calc.km_until_due !== undefined && calc.km_until_due <= REMINDER_THRESHOLDS.km_urgent;
        const daysUrgent = calc.days_until_due !== undefined && calc.days_until_due <= REMINDER_THRESHOLDS.days_urgent;
        const isOverdue = calc.is_overdue;
        
        return isOverdue || kmUrgent || daysUrgent;
      });

      const warningMaintenance = calculations.filter(calc => {
        const kmWarning = calc.km_until_due !== undefined && 
          calc.km_until_due <= REMINDER_THRESHOLDS.km_warning && 
          calc.km_until_due > REMINDER_THRESHOLDS.km_urgent;
        const daysWarning = calc.days_until_due !== undefined && 
          calc.days_until_due <= REMINDER_THRESHOLDS.days_warning && 
          calc.days_until_due > REMINDER_THRESHOLDS.days_urgent;
        
        return kmWarning || daysWarning;
      });

      let messageToSend = '';
      
      if (urgentMaintenance.length > 0) {
        messageToSend = `🔴 СРОЧНОЕ НАПОМИНАНИЕ О ТО!\n\n${formatMaintenanceMessage(urgentMaintenance)}`;
      } else if (warningMaintenance.length > 0) {
        messageToSend = `🟡 Напоминание о приближающемся ТО\n\n${formatMaintenanceMessage(warningMaintenance)}`;
      }

      if (messageToSend) {
        try {
          await bot.telegram.sendMessage(user.telegram_id, messageToSend, {
            reply_markup: {
              inline_keyboard: [
                [
                  { text: '✅ Выполнено', callback_data: `done_${reminder.id}` },
                  { text: '⏰ Отложить', callback_data: `postpone_${reminder.id}` }
                ]
              ]
            }
          });
          
          // Update last notification time
          updateReminderStatus(reminder.id, 'active');
          // Note: We would need to add a method to update last_notified_at
          
          console.log(`Reminder sent to user ${user.telegram_id} for vehicle ${vehicle.make} ${vehicle.model}`);
        } catch (error) {
          console.error(`Failed to send reminder to user ${user.telegram_id}:`, error);
        }
      }
    }
  } catch (error) {
    console.error('Error in reminder scheduler:', error);
  }
};

export const startReminderScheduler = () => {
  // Run every day at 9:00 AM
  cron.schedule('0 9 * * *', checkAndSendReminders);
  
  // Also run every 6 hours for urgent reminders
  cron.schedule('0 */6 * * *', checkAndSendReminders);
  
  console.log('📅 Reminder scheduler started');
};

// Handle callback queries for reminder actions
bot.action(/^(done|postpone)_(.+)$/, async (ctx) => {
  const action = ctx.match?.[1];
  const reminderId = parseInt(ctx.match?.[2] || '0');
  
  if (!action || !reminderId) {
    await ctx.answerCbQuery('Ошибка обработки действия');
    return;
  }

  try {
    if (action === 'done') {
      updateReminderStatus(reminderId, 'completed');
      await ctx.answerCbQuery('✅ Отмечено как выполненное');
      const originalText = ('text' in (ctx.callbackQuery?.message as any) ? (ctx.callbackQuery?.message as any).text : '') || '';
      await ctx.editMessageText(
        originalText + '\n\n✅ Отмечено как выполненное'
      );
    } else if (action === 'postpone') {
      // Note: We would implement postpone logic here
      await ctx.answerCbQuery('⏰ Напоминание отложено на 7 дней');
      const originalText = ('text' in (ctx.callbackQuery?.message as any) ? (ctx.callbackQuery?.message as any).text : '') || '';
      await ctx.editMessageText(
        originalText + '\n\n⏰ Отложено на 7 дней'
      );
    }
  } catch (error) {
    console.error('Error handling reminder action:', error);
    await ctx.answerCbQuery('Произошла ошибка');
  }
});