-- Users table
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    telegram_id INTEGER UNIQUE NOT NULL,
    name TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Vehicles table
CREATE TABLE IF NOT EXISTS vehicles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    make TEXT NOT NULL,
    model TEXT NOT NULL,
    year INTEGER NOT NULL,
    engine TEXT,
    vin TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
);

-- Vehicle state (current odometer reading)
CREATE TABLE IF NOT EXISTS vehicle_state (
    vehicle_id INTEGER PRIMARY KEY,
    current_odometer INTEGER NOT NULL DEFAULT 0,
    last_odometer_update_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (vehicle_id) REFERENCES vehicles (id)
);

-- Service items (maintenance tasks)
CREATE TABLE IF NOT EXISTS service_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vehicle_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    interval_km INTEGER,
    interval_days INTEGER,
    notes TEXT,
    FOREIGN KEY (vehicle_id) REFERENCES vehicles (id)
);

-- Service records (completed maintenance)
CREATE TABLE IF NOT EXISTS service_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vehicle_id INTEGER NOT NULL,
    service_item_id INTEGER NOT NULL,
    odometer_at_service INTEGER NOT NULL,
    service_date DATETIME NOT NULL,
    notes TEXT,
    FOREIGN KEY (vehicle_id) REFERENCES vehicles (id),
    FOREIGN KEY (service_item_id) REFERENCES service_items (id)
);

-- Reminders
CREATE TABLE IF NOT EXISTS reminders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vehicle_id INTEGER NOT NULL,
    service_item_id INTEGER NOT NULL,
    next_due_odometer INTEGER,
    next_due_date DATETIME,
    last_notified_at DATETIME,
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'completed', 'postponed')),
    FOREIGN KEY (vehicle_id) REFERENCES vehicles (id),
    FOREIGN KEY (service_item_id) REFERENCES service_items (id)
);

-- Schedule cache for normalized service schedules
CREATE TABLE IF NOT EXISTS schedules_cache (
    make TEXT NOT NULL,
    model TEXT NOT NULL,
    year INTEGER NOT NULL,
    raw_source TEXT NOT NULL,
    normalized_json TEXT NOT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (make, model, year)
);

-- Indexes for better performance
CREATE INDEX IF NOT EXISTS idx_vehicles_user_id ON vehicles (user_id);
CREATE INDEX IF NOT EXISTS idx_service_items_vehicle_id ON service_items (vehicle_id);
CREATE INDEX IF NOT EXISTS idx_service_records_vehicle_id ON service_records (vehicle_id);
CREATE INDEX IF NOT EXISTS idx_service_records_service_item_id ON service_records (service_item_id);
CREATE INDEX IF NOT EXISTS idx_reminders_vehicle_id ON reminders (vehicle_id);
CREATE INDEX IF NOT EXISTS idx_reminders_status ON reminders (status);