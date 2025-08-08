import Database from 'better-sqlite3';
import { readFileSync } from 'fs';
import { join } from 'path';
import type { 
  User, 
  Vehicle, 
  VehicleState, 
  ServiceItem, 
  ServiceRecord, 
  Reminder, 
  ScheduleCache 
} from '../types';

const dbPath = process.env.DATABASE_PATH || './database.sqlite';
const db = new Database(dbPath);

// Enable foreign key constraints
db.pragma('foreign_keys = ON');

// Initialize database with schema
export const initializeDatabase = () => {
  const schemaPath = join(__dirname, 'schema.sql');
  const schema = readFileSync(schemaPath, 'utf-8');
  db.exec(schema);
};

// User operations
export const createUser = (telegramId: number, name: string): User => {
  const stmt = db.prepare(`
    INSERT INTO users (telegram_id, name) 
    VALUES (?, ?) 
    RETURNING *
  `);
  return stmt.get(telegramId, name) as User;
};

export const getUserByTelegramId = (telegramId: number): User | undefined => {
  const stmt = db.prepare('SELECT * FROM users WHERE telegram_id = ?');
  return stmt.get(telegramId) as User | undefined;
};

export const getUserById = (id: number): User | undefined => {
  const stmt = db.prepare('SELECT * FROM users WHERE id = ?');
  return stmt.get(id) as User | undefined;
};

// Vehicle operations
export const createVehicle = (
  userId: number, 
  make: string, 
  model: string, 
  year: number, 
  engine?: string, 
  vin?: string
): Vehicle => {
  const stmt = db.prepare(`
    INSERT INTO vehicles (user_id, make, model, year, engine, vin) 
    VALUES (?, ?, ?, ?, ?, ?) 
    RETURNING *
  `);
  return stmt.get(userId, make, model, year, engine, vin) as Vehicle;
};

export const getVehiclesByUserId = (userId: number): Vehicle[] => {
  const stmt = db.prepare('SELECT * FROM vehicles WHERE user_id = ?');
  return stmt.all(userId) as Vehicle[];
};

export const getVehicleById = (vehicleId: number): Vehicle | undefined => {
  const stmt = db.prepare('SELECT * FROM vehicles WHERE id = ?');
  return stmt.get(vehicleId) as Vehicle | undefined;
};

// Vehicle state operations
export const updateVehicleOdometer = (vehicleId: number, odometer: number): void => {
  const stmt = db.prepare(`
    INSERT INTO vehicle_state (vehicle_id, current_odometer, last_odometer_update_at) 
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(vehicle_id) DO UPDATE SET
      current_odometer = excluded.current_odometer,
      last_odometer_update_at = excluded.last_odometer_update_at
  `);
  stmt.run(vehicleId, odometer);
};

export const getVehicleState = (vehicleId: number): VehicleState | undefined => {
  const stmt = db.prepare('SELECT * FROM vehicle_state WHERE vehicle_id = ?');
  return stmt.get(vehicleId) as VehicleState | undefined;
};

// Service item operations
export const createServiceItem = (
  vehicleId: number, 
  name: string, 
  intervalKm?: number, 
  intervalDays?: number, 
  notes?: string
): ServiceItem => {
  const stmt = db.prepare(`
    INSERT INTO service_items (vehicle_id, name, interval_km, interval_days, notes) 
    VALUES (?, ?, ?, ?, ?) 
    RETURNING *
  `);
  return stmt.get(vehicleId, name, intervalKm, intervalDays, notes) as ServiceItem;
};

export const getServiceItemsByVehicleId = (vehicleId: number): ServiceItem[] => {
  const stmt = db.prepare('SELECT * FROM service_items WHERE vehicle_id = ?');
  return stmt.all(vehicleId) as ServiceItem[];
};

export const updateServiceItem = (
  id: number, 
  intervalKm?: number, 
  intervalDays?: number, 
  notes?: string
): void => {
  const stmt = db.prepare(`
    UPDATE service_items 
    SET interval_km = ?, interval_days = ?, notes = ?
    WHERE id = ?
  `);
  stmt.run(intervalKm, intervalDays, notes, id);
};

export const deleteServiceItem = (id: number): void => {
  const stmt = db.prepare('DELETE FROM service_items WHERE id = ?');
  stmt.run(id);
};

// Service record operations
export const createServiceRecord = (
  vehicleId: number,
  serviceItemId: number,
  odometerAtService: number,
  serviceDate: string,
  notes?: string
): ServiceRecord => {
  const stmt = db.prepare(`
    INSERT INTO service_records (vehicle_id, service_item_id, odometer_at_service, service_date, notes) 
    VALUES (?, ?, ?, ?, ?) 
    RETURNING *
  `);
  return stmt.get(vehicleId, serviceItemId, odometerAtService, serviceDate, notes) as ServiceRecord;
};

export const getLastServiceRecord = (serviceItemId: number): ServiceRecord | undefined => {
  const stmt = db.prepare(`
    SELECT * FROM service_records 
    WHERE service_item_id = ? 
    ORDER BY service_date DESC, odometer_at_service DESC 
    LIMIT 1
  `);
  return stmt.get(serviceItemId) as ServiceRecord | undefined;
};

export const getServiceRecordsByVehicleId = (vehicleId: number): ServiceRecord[] => {
  const stmt = db.prepare('SELECT * FROM service_records WHERE vehicle_id = ? ORDER BY service_date DESC');
  return stmt.all(vehicleId) as ServiceRecord[];
};

// Reminder operations
export const createReminder = (
  vehicleId: number,
  serviceItemId: number,
  nextDueOdometer?: number,
  nextDueDate?: string
): Reminder => {
  const stmt = db.prepare(`
    INSERT INTO reminders (vehicle_id, service_item_id, next_due_odometer, next_due_date, status) 
    VALUES (?, ?, ?, ?, 'active') 
    RETURNING *
  `);
  return stmt.get(vehicleId, serviceItemId, nextDueOdometer, nextDueDate) as Reminder;
};

export const updateReminderStatus = (id: number, status: string): void => {
  const stmt = db.prepare('UPDATE reminders SET status = ? WHERE id = ?');
  stmt.run(status, id);
};

export const getActiveReminders = (): Reminder[] => {
  const stmt = db.prepare('SELECT * FROM reminders WHERE status = ?');
  return stmt.all('active') as Reminder[];
};

export const getRemindersByVehicleId = (vehicleId: number): Reminder[] => {
  const stmt = db.prepare('SELECT * FROM reminders WHERE vehicle_id = ?');
  return stmt.all(vehicleId) as Reminder[];
};

// Schedule cache operations
export const cacheServiceSchedule = (
  make: string, 
  model: string, 
  year: number, 
  rawSource: string, 
  normalizedJson: string
): void => {
  const stmt = db.prepare(`
    INSERT INTO schedules_cache (make, model, year, raw_source, normalized_json, updated_at) 
    VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(make, model, year) DO UPDATE SET
      raw_source = excluded.raw_source,
      normalized_json = excluded.normalized_json,
      updated_at = excluded.updated_at
  `);
  stmt.run(make, model, year, rawSource, normalizedJson);
};

export const getCachedServiceSchedule = (make: string, model: string, year: number): ScheduleCache | undefined => {
  const stmt = db.prepare('SELECT * FROM schedules_cache WHERE make = ? AND model = ? AND year = ?');
  return stmt.get(make, model, year) as ScheduleCache | undefined;
};

// Intentionally not exporting raw db instance to avoid leaking external types