export interface NativeAndroidStatus {
  notificationsGranted: boolean;
  storageGranted: boolean;
  appPrivateStorageReady: boolean;
  batteryUnrestricted: boolean;
  foregroundServiceRunning: boolean;
  serverUrl: string;
  sdkInt: number;
}

interface PanelNativeBridge {
  getStatus: () => Promise<NativeAndroidStatus>;
  requestRuntimePermissions: () => Promise<NativeAndroidStatus>;
  requestBatteryExemption: () => Promise<NativeAndroidStatus>;
  initializeStorageAndDatabase: () => Promise<{ ok: boolean; dataDir: string }>;
  startLocalServer: () => Promise<NativeAndroidStatus & { ok: boolean }>;
}

function getBridge(): PanelNativeBridge | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { PanelNative?: PanelNativeBridge } } }).Capacitor;
  if (!cap?.Plugins?.PanelNative) return null;
  return cap.Plugins.PanelNative;
}

export function isNativeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { PanelNative?: unknown } } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.() || cap?.Plugins?.PanelNative || window.location.protocol === 'capacitor:');
}

export const nativeAndroid = {
  isAvailable: () => Boolean(getBridge()),
  getStatus: () => getBridge()!.getStatus(),
  requestRuntimePermissions: () => getBridge()!.requestRuntimePermissions(),
  requestBatteryExemption: () => getBridge()!.requestBatteryExemption(),
  initializeStorageAndDatabase: () => getBridge()!.initializeStorageAndDatabase(),
  startLocalServer: () => getBridge()!.startLocalServer(),
};
