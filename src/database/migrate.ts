import { initializeDatabase } from './index';

// Simple migration runner for MVP
const runMigrations = () => {
  console.log('Running database migrations...');
  
  try {
    initializeDatabase();
    console.log('✅ Database initialized successfully');
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
};

// Run migrations if this file is executed directly
if (require.main === module) {
  runMigrations();
}

export { runMigrations };