import { sanitizeMarketUrl } from '../engine/bom';

export interface PortalConfig {
  /** GitHub repository slug (`owner/repo`) used for Desktop .EXE releases */
  githubRepoSlug: string;
  /** YouTube channel or walkthrough playlist URL */
  youtubeUrl: string;
  /** Direct message link (e.g., WhatsApp / Telegram) */
  dmUrl: string;
  /** 1-on-1 call booking link (e.g., Cal.com / Calendly) */
  callUrl: string;
  /** Pro tier monthly/one-time price in INR */
  proPriceInr: number;
}

export const PORTAL_CONFIG: PortalConfig = {
  githubRepoSlug: 'aerogrid-2d/aerogrid-2d',
  youtubeUrl: 'https://www.youtube.com/',
  dmUrl: 'https://wa.me/',
  callUrl: 'https://cal.com/',
  proPriceInr: 99,
};

export interface SafePortalLinks {
  githubUrl: string | null;
  youtubeUrl: string | null;
  dmUrl: string | null;
  callUrl: string | null;
}

export function getSafePortalLinks(config: PortalConfig): SafePortalLinks {
  const cleanSlug = config.githubRepoSlug.trim().replace(/^\/+|\/+$/g, '');
  const rawGithub = cleanSlug ? `https://github.com/${cleanSlug}` : '';
  return {
    githubUrl: sanitizeMarketUrl(rawGithub),
    youtubeUrl: sanitizeMarketUrl(config.youtubeUrl),
    dmUrl: sanitizeMarketUrl(config.dmUrl),
    callUrl: sanitizeMarketUrl(config.callUrl),
  };
}
