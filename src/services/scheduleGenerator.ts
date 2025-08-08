import { 
  getCachedServiceSchedule, 
  cacheServiceSchedule, 
  createServiceItem 
} from '../database';
import type { NormalizedServiceSchedule } from '../types';

// Default service schedules for common car makes
const DEFAULT_SCHEDULES: Record<string, NormalizedServiceSchedule[]> = {
  default: [
    { name: 'Замена моторного масла', interval_km: 10000, interval_days: 365 },
    { name: 'Замена масляного фильтра', interval_km: 10000 },
    { name: 'Замена воздушного фильтра', interval_km: 20000 },
    { name: 'Замена салонного фильтра', interval_km: 15000, interval_days: 365 },
    { name: 'Замена свечей зажигания', interval_km: 30000 },
    { name: 'Замена тормозной жидкости', interval_days: 730 },
    { name: 'Замена охлаждающей жидкости', interval_km: 60000, interval_days: 1460 },
    { name: 'Проверка тормозных колодок', interval_km: 20000 },
    { name: 'Замена ремня ГРМ', interval_km: 80000, interval_days: 2190 }
  ],
};

export const generateServiceSchedule = async (
  make: string, 
  model: string, 
  year: number
): Promise<NormalizedServiceSchedule[]> => {
  // Check cache first
  const cached = getCachedServiceSchedule(make, model, year);
  if (cached) {
    try {
      return JSON.parse(cached.normalized_json);
    } catch (error) {
      console.error('Error parsing cached schedule:', error);
    }
  }

  // Use brand-specific schedule or default
  const makeLower = make.toLowerCase();
  const schedule = DEFAULT_SCHEDULES[makeLower] || DEFAULT_SCHEDULES.default;

  // Adjust intervals based on car age
  const currentYear = new Date().getFullYear();
  const carAge = currentYear - year;
  const adjustedSchedule = schedule.map(item => ({
    ...item,
    // Reduce intervals for older cars
    interval_km: item.interval_km ? Math.max(item.interval_km * (carAge > 10 ? 0.8 : 1), 5000) : undefined,
    interval_days: item.interval_days ? Math.max(item.interval_days * (carAge > 10 ? 0.9 : 1), 180) : undefined
  }));

  // Cache the result
  const rawSource = `Generated from default schedule for ${make} ${model} ${year}`;
  cacheServiceSchedule(make, model, year, rawSource, JSON.stringify(adjustedSchedule));

  return adjustedSchedule;
};

export const createServiceItemsFromSchedule = async (
  vehicleId: number,
  schedule: NormalizedServiceSchedule[]
): Promise<void> => {
  for (const item of schedule) {
    createServiceItem(
      vehicleId,
      item.name,
      item.interval_km,
      item.interval_days,
      item.consumables ? `Расходники: ${item.consumables.join(', ')}` : undefined
    );
  }
};

export const searchServiceScheduleOnline = async (
  make: string, 
  model: string, 
  year: number
): Promise<string | null> => {
  // Placeholder for online search functionality
  // Will be implemented with Tavily/SerpAPI integration
  console.log(`Searching online for ${make} ${model} ${year} service schedule...`);
  return null;
};

export const normalizeServiceScheduleWithLLM = async (
  rawText: string
): Promise<NormalizedServiceSchedule[]> => {
  // Placeholder for LLM normalization
  // Will be implemented with GigaChat integration
  console.log('Normalizing service schedule with LLM...');
  return DEFAULT_SCHEDULES.default;
};