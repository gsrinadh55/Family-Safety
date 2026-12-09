import type { Timestamp } from 'firebase/firestore';

export function timestampToDate(ts: Timestamp | null | undefined): Date | null {
  if (!ts) return null;
  if (typeof ts.toDate === 'function') {
    return ts.toDate();
  }
  return null;
}

export function formatRelativeTime(ts: Timestamp | null | undefined): string {
  const date = timestampToDate(ts);
  if (!date) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDateTime(ts: Timestamp | null | undefined): string {
  const date = timestampToDate(ts);
  if (!date) return 'Pending timestamp';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Determines whether a shared location is genuinely LIVE right now.
 * Never labels an old or stopped location as LIVE:
 * must have isSharing === true AND an update received within the last 10 minutes.
 */
export function isLocationActivelyLive(
  isSharing: boolean,
  updatedAt: Timestamp | null | undefined,
  maxAgeMs = 10 * 60 * 1000
): boolean {
  if (!isSharing) return false;
  const date = timestampToDate(updatedAt);
  if (!date) return true; // Just submitted via serverTimestamp pending latency compensation
  return Date.now() - date.getTime() <= maxAgeMs;
}

export function buildGoogleMapsDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    `${lat},${lng}`
  )}`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
