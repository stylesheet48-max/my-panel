import os from 'node:os';
import type { StorageManager } from './storage.ts';

interface CpuSample {
  idle: number;
  total: number;
}

let prevSample: CpuSample | null = null;

function readCpuSample(): CpuSample | null {
  try {
    const cpus = os.cpus();
    if (!cpus || cpus.length === 0) return null;
    let idle = 0;
    let total = 0;
    for (const cpu of cpus) {
      idle += cpu.times.idle;
      total += cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.idle + cpu.times.irq;
    }
    return total > 0 ? { idle, total } : null;
  } catch {
    return null;
  }
}

export function getRealCpuUsagePercent(): { value: number | null; availability: 'available' | 'unavailable'; note?: string } {
  const current = readCpuSample();
  if (!current) {
    return { value: null, availability: 'unavailable', note: 'Not Available (OS restricted /proc/stat)' };
  }
  if (!prevSample) {
    prevSample = current;
    return { value: null, availability: 'unavailable', note: 'Calibrating CPU tick' };
  }
  const idleDelta = current.idle - prevSample.idle;
  const totalDelta = current.total - prevSample.total;
  prevSample = current;
  if (totalDelta <= 0) return { value: null, availability: 'unavailable', note: 'Insufficient CPU tick delta' };
  const usage = Math.max(0, Math.min(100, Math.round(((totalDelta - idleDelta) / totalDelta) * 1000) / 10));
  return { value: usage, availability: 'available' };
}

export function getSystemSnapshot(storage: StorageManager, appStartedAtMs: number) {
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const usedBytes = Math.max(0, totalBytes - freeBytes);
  const usedPercent = totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 1000) / 10 : 0;

  return {
    appUptimeMs: Math.max(0, Date.now() - appStartedAtMs),
    systemUptimeSec: Math.round(os.uptime()),
    platform: process.platform,
    arch: process.arch,
    nodeVersion: process.version,
    cpu: getRealCpuUsagePercent(),
    ram: {
      totalBytes,
      freeBytes,
      usedBytes,
      usedPercent,
      processRssBytes: process.memoryUsage().rss,
      availability: totalBytes > 0 ? ('available' as const) : ('unavailable' as const),
    },
    storage: storage.getStorageBreakdown(),
  };
}
