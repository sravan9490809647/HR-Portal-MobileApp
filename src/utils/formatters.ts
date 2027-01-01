export const getInitials = (name?: string): string => {
  if (!name) return '?';
  const clean = name.replace(/^#/, '').trim();
  const parts = clean.split(/[\s-_]+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

/**
 * Parses an ISO date/time string returned by the .NET backend as UTC even when
 * the server omits the trailing `Z` (e.g. "2027-01-01T05:43:12"), so JS converts
 * it accurately to the user's current local device timezone.
 *
 * Date-only strings like "2027-01-01" are kept as local calendar dates so they
 * never shift to the previous day in negative timezones.
 */
export const parseServerDate = (iso?: string | null): Date | null => {
  if (!iso) return null;
  const raw = String(iso).trim();
  if (!raw) return null;

  // Date-only string (YYYY-MM-DD): treat as local calendar date
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  // Already includes timezone offset (Z, +HH:MM, -HH:MM)
  if (/[zZ]|[+-]\d{2}:\d{2}$/.test(raw)) {
    const d = new Date(raw);
    return isNaN(d.getTime()) ? null : d;
  }

  // Datetime without timezone suffix from ASP.NET Core / SQL Server -> treat as UTC
  const normalized = raw.replace(' ', 'T') + 'Z';
  const d = new Date(normalized);
  return isNaN(d.getTime()) ? null : d;
};

export const formatTime = (iso?: string | null): string => {
  const d = parseServerDate(iso);
  if (!d) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export const formatDate = (iso?: string | null): string => {
  const d = parseServerDate(iso);
  if (!d) return '';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
};

export const formatShortDate = (iso?: string | null): string => {
  const d = parseServerDate(iso);
  if (!d) return '';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

export const formatChatTimestamp = (iso?: string | null): string => {
  const d = parseServerDate(iso);
  if (!d) return '';
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1 && diffMs >= -60000) return 'Now';
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

export const formatDuration = (totalSeconds: number): string => {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
};

export const formatWorkMinutes = (minutes?: number): string => {
  if (!minutes || minutes <= 0) return '0h 00m';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
};

export const formatFileSize = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let val = bytes;
  let i = 0;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i++;
  }
  return `${val.toFixed(val < 10 && i > 0 ? 1 : 0)} ${units[i]}`;
};

export const formatCurrency = (amount?: number): string => {
  if (amount == null || isNaN(amount)) return '₹0';
  return `₹${Number(amount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

export const getGreeting = (): string => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
};

export const isImageContentType = (contentType?: string): boolean => {
  return (contentType || '').toLowerCase().startsWith('image/');
};

export const normalizePoll = (
  metadataJson: string
): { question: string; options: Array<{ id: number; text: string; voterIds: number[] }> } | null => {
  try {
    const raw = JSON.parse(metadataJson);
    const question = raw.question ?? raw.Question ?? '';
    const opts = raw.options ?? raw.Options ?? [];
    return {
      question,
      options: opts.map((o: any) => ({
        id: o.id ?? o.Id ?? 0,
        text: o.text ?? o.Text ?? '',
        voterIds: o.voterIds ?? o.VoterIds ?? [],
      })),
    };
  } catch {
    return null;
  }
};
