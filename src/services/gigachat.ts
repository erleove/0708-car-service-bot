import { http } from './httpClient';
import { randomUUID } from 'crypto';

type GigaChatAuth = { access_token: string; expires_at: number };
let cachedAuth: GigaChatAuth | null = null;

const getApiUrl = () => process.env.GIGACHAT_API_URL || 'https://gigachat.devices.sberbank.ru/api/v1';
const getOAuthUrl = () => process.env.GIGACHAT_OAUTH_URL || 'https://ngw.devices.sberbank.ru:9443/api/v2/oauth';

const getAuth = async (forceRefresh = false): Promise<string> => {
  if (!forceRefresh && cachedAuth && cachedAuth.expires_at > Date.now() + 60_000) {
    return cachedAuth.access_token;
  }

  const clientId = process.env.GIGACHAT_CLIENT_ID || '';
  const clientSecret = process.env.GIGACHAT_CLIENT_SECRET || '';
  const scope = process.env.GIGACHAT_SCOPE || 'GIGACHAT_API_PERS';
  if (!clientId || !clientSecret) throw new Error('GigaChat credentials are not set');

  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

  const resp = await http.post(
    getOAuthUrl(),
    new URLSearchParams({ scope }),
    {
      headers: {
        Authorization: `Basic ${basic}`,
        RqUID: randomUUID(),
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json'
      }
    }
  );

  const { access_token, expires_at, expires_in } = resp.data;
  cachedAuth = {
    access_token,
    expires_at: expires_at ? Date.parse(expires_at) : Date.now() + (expires_in || 3000) * 1000
  };
  return access_token as string;
};

export const gigachatComplete = async (prompt: string): Promise<string> => {
  const doRequest = (token: string) => http.post(
    `${getApiUrl()}/chat/completions`,
    {
      model: 'GigaChat-Pro',
      messages: [
        { role: 'system', content: 'Верни строго JSON по заданной схеме.' },
        { role: 'user', content: prompt }
      ],
      stream: false,
      temperature: 0.1
    },
    { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } }
  );

  let token = await getAuth();
  try {
    const r = await doRequest(token);
    return r.data?.choices?.[0]?.message?.content || '';
  } catch (e: any) {
    if (e.response?.status === 401 || e.response?.status === 403) {
      token = await getAuth(true);
      const r = await doRequest(token);
      return r.data?.choices?.[0]?.message?.content || '';
    }
    throw e;
  }
};