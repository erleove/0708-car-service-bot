import { differenceInDays, addDays } from 'date-fns';
import {
  getServiceItemsByVehicleId,
  getLastServiceRecord,
  getVehicleState,
  createReminder,
  getRemindersByVehicleId
} from '../database';
import type { ServiceItem, NextDueCalculation } from '../types';

export const calculateNextDue = (
  serviceItem: ServiceItem,
  currentOdometer: number,
  currentDate: Date = new Date()
): NextDueCalculation => {
  const lastRecord = getLastServiceRecord(serviceItem.id);
  const hasLastRecord = Boolean(lastRecord);
  
  let nextDueOdometer: number | undefined;
  let nextDueDate: Date | undefined;
  let kmUntilDue: number | undefined;
  let daysUntilDue: number | undefined;

  // Calculate next due based on mileage
  if (serviceItem.interval_km) {
    if (hasLastRecord) {
      const lastOdometer = lastRecord!.odometer_at_service;
      nextDueOdometer = lastOdometer + serviceItem.interval_km;
      kmUntilDue = nextDueOdometer - currentOdometer;
    } else {
      const interval = serviceItem.interval_km;
      const completedIntervals = Math.floor(currentOdometer / interval);
      nextDueOdometer = (completedIntervals + 1) * interval;
      kmUntilDue = nextDueOdometer - currentOdometer;
    }
  }

  // Calculate next due based on time
  if (serviceItem.interval_days) {
    if (hasLastRecord && lastRecord?.service_date) {
      const lastDate = new Date(lastRecord.service_date);
      nextDueDate = addDays(lastDate, serviceItem.interval_days);
      daysUntilDue = differenceInDays(nextDueDate, currentDate);
    } else {
      nextDueDate = addDays(currentDate, serviceItem.interval_days);
      daysUntilDue = differenceInDays(nextDueDate, currentDate);
    }
  }

  // Determine if overdue
  const isOverdueByMileage = hasLastRecord && kmUntilDue !== undefined && kmUntilDue <= 0;
  const isOverdueByTime = hasLastRecord && daysUntilDue !== undefined && daysUntilDue <= 0;
  const isOverdue = isOverdueByMileage || isOverdueByTime;

  return {
    service_item: serviceItem,
    next_due_odometer: nextDueOdometer,
    next_due_date: nextDueDate,
    days_until_due: daysUntilDue,
    km_until_due: kmUntilDue,
    is_overdue: isOverdue,
    has_history: hasLastRecord
  };
};

export const calculateAllNextDue = (vehicleId: number): NextDueCalculation[] => {
  const serviceItems = getServiceItemsByVehicleId(vehicleId);
  const vehicleState = getVehicleState(vehicleId);
  const currentOdometer = vehicleState?.current_odometer || 0;

  return serviceItems.map(item => calculateNextDue(item, currentOdometer));
};

export const getUpcomingMaintenance = (vehicleId: number, daysAhead: number = 30, kmAhead: number = 2000): NextDueCalculation[] => {
  const allDue = calculateAllNextDue(vehicleId);
  
  return allDue.filter(calc => {
    const isDueByTime = calc.days_until_due !== undefined && calc.days_until_due <= daysAhead;
    const isDueByMileage = calc.km_until_due !== undefined && calc.km_until_due <= kmAhead;
    return calc.is_overdue || isDueByTime || isDueByMileage;
  }).sort((a, b) => {
    // Sort by urgency: overdue first, then by closest due date/mileage
    if (a.is_overdue && !b.is_overdue) return -1;
    if (!a.is_overdue && b.is_overdue) return 1;
    
    // Compare by days if both have time-based intervals
    if (a.days_until_due !== undefined && b.days_until_due !== undefined) {
      return a.days_until_due - b.days_until_due;
    }
    
    // Compare by km if both have mileage-based intervals
    if (a.km_until_due !== undefined && b.km_until_due !== undefined) {
      return a.km_until_due - b.km_until_due;
    }
    
    // Prefer time-based over mileage-based
    if (a.days_until_due !== undefined) return -1;
    if (b.days_until_due !== undefined) return 1;
    
    return 0;
  });
};

export const updateReminders = (vehicleId: number): void => {
  const upcomingMaintenance = getUpcomingMaintenance(vehicleId);
  const existingReminders = getRemindersByVehicleId(vehicleId);
  
  // Create reminders for upcoming maintenance that don't have active reminders
  upcomingMaintenance.forEach(calc => {
    const hasActiveReminder = existingReminders.some(
      reminder => reminder.service_item_id === calc.service_item.id && reminder.status === 'active'
    );
    
    if (!hasActiveReminder) {
      createReminder(
        vehicleId,
        calc.service_item.id,
        calc.next_due_odometer,
        calc.next_due_date?.toISOString()
      );
    }
  });
};

export const formatMaintenanceMessage = (calculations: NextDueCalculation[]): string => {
  if (calculations.length === 0) {
    return 'На данный момент никакое техническое обслуживание не записано! ✅';
  }

  let message = '🔧 Ближайшее техническое обслуживание:\n\n';
  
  calculations.slice(0, 5).forEach((calc, index) => {
    const { service_item, km_until_due, days_until_due, is_overdue, has_history } = calc;
    
    let status = '';
    if (has_history) {
      if (is_overdue) {
        status = '🔴 ПРОСРОЧЕНО';
      } else if ((km_until_due !== undefined && km_until_due <= 200) || (days_until_due !== undefined && days_until_due <= 7)) {
        status = '🟡 СКОРО';
      } else {
        status = '🟢';
      }
    }
    
    message += `${index + 1}. ${status} ${service_item.name}\n`;
    
    if (has_history && km_until_due !== undefined) {
      if (km_until_due <= 0 && is_overdue) {
        message += `   Превышен пробег на ${Math.abs(km_until_due)} км\n`;
      } else {
        message += `   Осталось: ${km_until_due} км\n`;
      }
    }
    
    if (has_history && days_until_due !== undefined) {
      if (days_until_due <= 0 && is_overdue) {
        message += `   Просрочено на ${Math.abs(days_until_due)} дней\n`;
      } else {
        message += `   Осталось: ${days_until_due} дней\n`;
      }
    }
    
    if (!has_history) {
      const intervals = [];
      if (service_item.interval_km) {
        intervals.push(`каждые ${service_item.interval_km.toLocaleString()} км`);
      }
      if (service_item.interval_days) {
        intervals.push(`каждые ${service_item.interval_days} дней`);
      }
      if (intervals.length > 0) {
        message += `   ${intervals.join(' или ')}\n`;
      }
    }
    
    message += '\n';
  });

  return message;
};