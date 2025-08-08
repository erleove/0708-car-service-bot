// Placeholder for NLP processing with GigaChat
// This will be implemented after basic bot functionality is working

import { z } from 'zod';
import { gigachatComplete } from './gigachat';

export interface UserIntent {
  type: 'update_mileage' | 'record_service' | 'modify_interval' | 'show_plan' | 'unknown';
  entities: {
    mileage?: number;
    serviceType?: string;
    intervalValue?: number;
    intervalUnit?: 'km' | 'days';
  };
  confidence: number;
}

const allowedServices = [
  'масло',
  'масляный фильтр',
  'воздушный фильтр',
  'свечи',
  'тормозная жидкость',
  'охлаждающая жидкость',
  'салонный фильтр',
  'ремень ГРМ'
];

const intentSchema = z.object({
  type: z.enum(['update_mileage', 'record_service', 'modify_interval', 'show_plan', 'unknown']),
  entities: z.object({
    mileage: z.number().int().min(0).max(2_000_000).optional(),
    serviceType: z.string().trim().toLowerCase().refine(v => !v || allowedServices.includes(v), {
      message: 'unsupported service'
    }).optional(),
    intervalValue: z.number().int().min(1).max(200_000).optional(),
    intervalUnit: z.enum(['km', 'days']).optional()
  })
});

const buildPrompt = (text: string) => `Ты извлекаешь интент и сущности из сообщения владельца автомобиля.
Верни СТРОГО JSON без пояснений и форматирования, без кодовых блоков.

Доступные интенты:
- update_mileage: обновление текущего пробега
- record_service: запись выполненной работы по обслуживанию
- modify_interval: изменение интервала обслуживания
- show_plan: показать план ТО
- unknown: если не можешь определить интент

Схема JSON ответа:
{
  "type": "update_mileage | record_service | modify_interval | show_plan | unknown",
  "entities": {
    "mileage": число_км_или_null,
    "serviceType": "масло|масляный фильтр|воздушный фильтр|свечи|тормозная жидкость|охлаждающая жидкость|салонный фильтр|ремень ГРМ" или null,
    "intervalValue": число_или_null,
    "intervalUnit": "km|days" или null
  }
}

ВАЖНО:
- Нормализуй единицы: км/километр→km, день/дня/дней→days
- Если пользователь хочет изменить интервал обслуживания (например "замену масла каждые 8000 км"), это modify_interval
- Если пользователь сообщает о текущем пробеге автомобиля, это update_mileage
- Если пользователь сообщает о выполненной работе, это record_service

Сообщение пользователя: "${text}"`;

const parseWithLLM = async (text: string): Promise<UserIntent> => {
  console.log('[LLM] Input:', text);
  
  const prompt = buildPrompt(text);
  console.log('[LLM] Prompt:', prompt);
  
  const raw = await gigachatComplete(prompt);
  console.log('[LLM] Raw response:', raw);
  
  let parsed;
  try {
    parsed = JSON.parse(raw);
    console.log('[LLM] Parsed JSON:', parsed);
  } catch (error) {
    console.log('[LLM] JSON parse error:', error);
    throw error;
  }
  
  const validated = intentSchema.safeParse(parsed);
  if (!validated.success) {
    console.log('[LLM] Validation failed:', validated.error);
    return { type: 'unknown', entities: {}, confidence: 0.2 };
  }

  const v = validated.data;
  const result = {
    type: v.type,
    entities: {
      mileage: v.entities.mileage,
      serviceType: v.entities.serviceType,
      intervalValue: v.entities.intervalValue,
      intervalUnit: v.entities.intervalUnit
    },
    confidence: v.type === 'unknown' ? 0.4 : 0.9
  };
  
  console.log('[LLM] Final result:', result);
  return result;
};

// Regex parser removed - using only GigaChat for intent recognition

export const parseUserMessage = async (message: string): Promise<UserIntent> => {
  console.log('[NLP] Input message:', message);
  
  try {
    console.log('[NLP] Using GigaChat for intent recognition...');
    const result = await parseWithLLM(message);
    console.log('[NLP] GigaChat result:', result);
    return result;
  } catch (error) {
    console.log('[NLP] GigaChat failed:', error);
    // Fallback to unknown intent instead of regex
    return {
      type: 'unknown',
      entities: {},
      confidence: 0.1
    };
  }
};