import 'dotenv/config';
import express from 'express';
import { bot } from './bot';
import { initializeDatabase } from './database';
import { startReminderScheduler } from './services/reminderScheduler';
import type { Vehicle } from './types';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());

// Initialize database
initializeDatabase();

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Telegram webhook endpoint
app.post('/telegram/webhook', async (req, res) => {
  try {
    const headerSecret = req.get('x-telegram-bot-api-secret-token');
    if (process.env.TELEGRAM_WEBHOOK_SECRET && headerSecret !== process.env.TELEGRAM_WEBHOOK_SECRET) {
      return res.status(401).send('Unauthorized');
    }
    await bot.handleUpdate(req.body);
    res.status(200).send('OK');
  } catch (error) {
    console.error('Webhook error:', error);
    res.status(500).send('Error');
  }
});

// Debug endpoints (only in development)
if (process.env.NODE_ENV === 'development') {
  const { getUserByTelegramId, getVehiclesByUserId } = require('./database');
  const { calculateAllNextDue: calculateMaintenance } = require('./services/maintenanceCalculator');
  
  app.get('/debug/user/:telegramId', (req, res) => {
    try {
      const telegramId = parseInt(req.params.telegramId);
      const user = getUserByTelegramId(telegramId);
      
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      const vehicles = getVehiclesByUserId(user.id);
      const vehicleData = vehicles.map((vehicle: Vehicle) => ({
        ...vehicle,
        maintenance: calculateMaintenance(vehicle.id)
      }));

      res.json({ user, vehicles: vehicleData });
    } catch (error) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.post('/debug/recalc/:vehicleId', (req, res) => {
    try {
      const vehicleId = parseInt(req.params.vehicleId);
      const maintenance = calculateMaintenance(vehicleId);
      res.json({ vehicleId, maintenance });
    } catch (error) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });
}

// Set webhook if TELEGRAM_WEBHOOK_URL is provided
const setupWebhook = async () => {
  const webhookUrl = process.env.TELEGRAM_WEBHOOK_URL;
  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  
  if (webhookUrl) {
    try {
      await bot.telegram.setWebhook(webhookUrl + '/telegram/webhook', {
        secret_token: webhookSecret
      });
      console.log('Webhook set successfully');
    } catch (error) {
      console.error('Failed to set webhook:', error);
    }
  } else {
    console.log('No webhook URL provided, using polling mode');
    bot.launch();
  }
};

// Start the server
const startServer = async () => {
  try {
    // Start reminder scheduler
    startReminderScheduler();
    
    // Setup webhook or polling
    await setupWebhook();
    
    app.listen(PORT, () => {
      console.log(`🚗 Car Service Bot is running on port ${PORT}`);
      console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

// Graceful shutdown
process.once('SIGINT', () => {
  console.log('Received SIGINT, shutting down gracefully...');
  bot.stop('SIGINT');
  process.exit(0);
});

process.once('SIGTERM', () => {
  console.log('Received SIGTERM, shutting down gracefully...');
  bot.stop('SIGTERM');
  process.exit(0);
});

startServer();