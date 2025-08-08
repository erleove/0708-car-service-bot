export interface User {
  id: number;
  telegram_id: number;
  name: string;
  created_at: string;
}

export interface Vehicle {
  id: number;
  user_id: number;
  make: string;
  model: string;
  year: number;
  engine?: string;
  vin?: string;
  created_at: string;
}

export interface VehicleState {
  vehicle_id: number;
  current_odometer: number;
  last_odometer_update_at: string;
}

export interface ServiceItem {
  id: number;
  vehicle_id: number;
  name: string;
  interval_km?: number;
  interval_days?: number;
  notes?: string;
}

export interface ServiceRecord {
  id: number;
  vehicle_id: number;
  service_item_id: number;
  odometer_at_service: number;
  service_date: string;
  notes?: string;
}

export interface Reminder {
  id: number;
  vehicle_id: number;
  service_item_id: number;
  next_due_odometer?: number;
  next_due_date?: string;
  last_notified_at?: string;
  status: 'active' | 'completed' | 'postponed';
}

export interface ScheduleCache {
  make: string;
  model: string;
  year: number;
  raw_source: string;
  normalized_json: string;
  updated_at: string;
}

export interface NormalizedServiceSchedule {
  name: string;
  interval_km?: number;
  interval_days?: number;
  consumables?: string[];
}

export interface NextDueCalculation {
  service_item: ServiceItem;
  next_due_odometer?: number;
  next_due_date?: Date;
  days_until_due?: number;
  km_until_due?: number;
  is_overdue: boolean;
  has_history?: boolean;
}