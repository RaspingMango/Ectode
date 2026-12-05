import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { Language, TRANSLATIONS } from '../utils/i18n';
import { ThemeMode } from '../utils/theme';

interface OfflineIndicatorProps {
  lang?: Language;
  theme?: ThemeMode;
}

export function OfflineIndicator({ lang = 'ru', theme = 'dark' }: OfflineIndicatorProps) {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  const t = TRANSLATIONS[lang];
  const isDark = theme === 'dark';

  return (
    <div
      data-testid="offline-indicator"
      role="status"
      aria-live="polite"
      className={`border-b px-4 py-1.5 text-[11px] font-semibold flex items-center justify-center gap-2 transition-colors ${
        isDark
          ? 'bg-[#2b2416] border-amber-400/20 text-amber-200'
          : 'bg-amber-50 border-amber-200 text-amber-900'
      }`}
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>{t.pwaOfflineBadge}</span>
    </div>
  );
}
