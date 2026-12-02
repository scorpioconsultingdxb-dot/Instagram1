export interface ModuleErrorClassification {
  hasError: true;
  isChunkError: boolean;
}

/**
 * Classifies client-side dynamic module errors so lazy-loaded workspace tabs can
 * distinguish transient ChunkLoadError / network import failures from runtime bugs.
 */
export function classifyModuleLoadError(error: Error | null | undefined): ModuleErrorClassification {
  const message = String(error?.message ?? '');
  const isChunkError =
    error?.name === 'ChunkLoadError' ||
    /loading chunk|dynamically imported module|failed to fetch/i.test(message);
  return { hasError: true, isChunkError };
}
