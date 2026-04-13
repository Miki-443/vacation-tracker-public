const globalWindow = window as typeof window & {
  __env?: Record<string, string | undefined>;
  env?: Record<string, string | undefined>;
  parent?: typeof window;
};

const metaEnv = (import.meta as ImportMeta & {
  env?: Record<string, string | undefined>;
}).env;

const publicEnvEntries = Object.entries(metaEnv ?? {}).filter(([key, value]) => {
  if (typeof value !== 'string' || value.length === 0) {
    return false;
  }

  return key.startsWith('VITE_') || key.startsWith('NEXT_PUBLIC_');
});

const exposedEnv = Object.fromEntries(publicEnvEntries);

const assignEnv = (source: Record<string, string | undefined> | undefined | null) => {
  if (!source) {
    return;
  }

  const entries = Object.entries(source).filter(([, value]) => typeof value === 'string' && value.length > 0);

  if (entries.length === 0) {
    return;
  }

  const normalized = Object.fromEntries(entries);

  globalWindow.__env = globalWindow.__env ? { ...normalized, ...globalWindow.__env } : normalized;
  globalWindow.env = globalWindow.env ? { ...normalized, ...globalWindow.env } : normalized;
};

const parentEnv = (() => {
  try {
    if (globalWindow.parent && globalWindow.parent !== globalWindow) {
      const parentWindow = globalWindow.parent as typeof globalWindow;
      return parentWindow.__env ?? parentWindow.env ?? null;
    }
  } catch (error) {
    console.warn('[env-bootstrap] Unable to access parent env', error);
  }

  return null;
})();

assignEnv(parentEnv);
assignEnv(exposedEnv);
