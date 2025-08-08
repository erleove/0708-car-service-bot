import axios, { AxiosInstance } from 'axios';
import { readFileSync, existsSync } from 'fs';
import path from 'path';
import https from 'https';

const resolveCaPath = (rawPath: string) => {
  if (!rawPath) return undefined;
  if (rawPath.startsWith('/')) return rawPath;
  return path.resolve(process.cwd(), rawPath);
};

export const createHttpClient = (): AxiosInstance => {
  const caPathFromEnv = process.env.NODE_EXTRA_CA_CERTS || '';
  const resolvedCaPath = resolveCaPath(caPathFromEnv);

  let httpsAgent: https.Agent | undefined;
  if (resolvedCaPath && existsSync(resolvedCaPath)) {
    console.log('[HTTP] Loading CA from:', resolvedCaPath);
    const ca = readFileSync(resolvedCaPath);
    httpsAgent = new https.Agent({ 
      ca, 
      rejectUnauthorized: true,
      checkServerIdentity: () => undefined // Skip hostname verification for corporate proxies
    });
    console.log('[HTTP] CA loaded, agent created');
  } else {
    console.log('[HTTP] No CA path or file not found:', resolvedCaPath);
    // For development/testing - NOT for production
    if (process.env.NODE_ENV === 'development') {
      console.log('[HTTP] Development mode: allowing self-signed certificates');
      httpsAgent = new https.Agent({ 
        rejectUnauthorized: false 
      });
    }
  }

  return axios.create({
    timeout: 30000,
    httpsAgent
  });
};

export const http = createHttpClient();

