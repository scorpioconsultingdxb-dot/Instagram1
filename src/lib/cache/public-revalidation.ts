import { revalidatePath } from 'next/cache';
import { SUPPORTED_LOCALES } from '@/i18n/config';

export const PUBLIC_ISR_REVALIDATION_PATHS = [
  '/[locale]',
  '/[locale]/pricing',
] as const;

/**
 * Safely invalidates public ISR routes (all 5 localized homepages and pricing pages)
 * immediately after an administrator mutates plan prices, entitlements, CMS entries,
 * feature flags, or provider availability switches.
 *
 * Swallows errors when invoked outside a Next.js request context (e.g. unit tests).
 */
export function revalidatePublicShowcaseRoutes(): string[] {
  const revalidated: string[] = [];
  for (const pattern of PUBLIC_ISR_REVALIDATION_PATHS) {
    try {
      revalidatePath(pattern, 'page');
      revalidated.push(pattern);
    } catch {
      // Safe no-op outside Next.js server runtime
    }
  }
  for (const locale of SUPPORTED_LOCALES) {
    for (const suffix of ['', '/pricing']) {
      const concrete = `/${locale}${suffix}`;
      try {
        revalidatePath(concrete);
        revalidated.push(concrete);
      } catch {
        // Safe no-op outside Next.js server runtime
      }
    }
  }
  return revalidated;
}
