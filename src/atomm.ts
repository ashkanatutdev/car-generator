// Thin wrapper over the platform SDK. Outside the platform every call fails fast and we fall back.
export interface ExportFile { filename: string; blob: Blob }
type ToastType = 'info' | 'success' | 'warning' | 'error';
interface AtommSdk {
  app?: { getLocale?: () => Promise<string> };
  lifecycle?: { on: (event: 'export', handler: (ctx: { intent?: string }) => Promise<ExportFile | ExportFile[]>) => void };
  ui?: { toast?: (o: { type: ToastType; message: string; duration?: number }) => Promise<unknown> };
}
declare global { interface Window { atomm?: AtommSdk } }

const sdk = () => (typeof window !== 'undefined' ? window.atomm : undefined);

export async function getLocale() {
  try {
    const a = sdk();
    if (a?.app?.getLocale) return await a.app.getLocale();
  } catch { /* not on the platform */ }
  return 'en';
}

export function onExport(handler: (ctx: { intent?: string }) => Promise<ExportFile | ExportFile[]>) {
  const a = sdk();
  if (!a?.lifecycle?.on || !onPlatform()) return false;
  a.lifecycle.on('export', handler);
  return true;
}

let localToast: ((message: string) => void) | null = null;
export function setLocalToast(fn: (message: string) => void) { localToast = fn; }

// duration is in seconds. Outside the platform the SDK call rejects, so the app shows its own toast.
export function toast(message: string, type: ToastType = 'info') {
  const a = sdk();
  if (a?.ui?.toast && onPlatform()) {
    Promise.resolve().then(() => a.ui!.toast!({ type, message, duration: 2 })).catch(() => localToast?.(message));
    return;
  }
  localToast?.(message);
}

// The SDK loads anywhere, but platform features only work inside the Atomm frame
export const onPlatform = () => !!sdk()?.lifecycle && typeof window !== 'undefined' && window.self !== window.top;
