import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { playTapSound } from '../utils/audio';
import { Language, TRANSLATIONS } from '../utils/i18n';
import { ThemeMode } from '../utils/theme';

interface PWAInstallButtonProps {
  lang?: Language;
  theme?: ThemeMode;
  variant?: 'header' | 'card';
}

export function PWAInstallButton({
  lang = 'ru',
  theme = 'dark',
  variant = 'header',
}: PWAInstallButtonProps) {
  const { isInstallable, isIOS, canShowInstall, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const t = TRANSLATIONS[lang];
  const isDark = theme === 'dark';

  if (!canShowInstall) {
    return null;
  }

  const handleAction = () => {
    playTapSound();
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {variant === 'card' ? (
        <div
          data-testid="pwa-install-card"
          className={`rounded-[28px] p-5 shadow-xl transition-colors duration-200 border flex items-center justify-between gap-3 ${
            isDark
              ? 'bg-[#1e1f23] border-white/[0.04]'
              : 'bg-white border-black/[0.06] shadow-sm'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                isDark ? 'bg-[#244927] text-[#a8f09b]' : 'bg-[#e8f5e9] text-[#2e6c31]'
              }`}
            >
              <Download className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold leading-tight">{t.pwaInstallCardTitle}</div>
              <p className={`text-[10px] mt-0.5 leading-snug ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`}>
                {t.pwaInstallCardDesc}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="pwa-install-card-btn"
            onClick={handleAction}
            className={`px-4 py-2 rounded-full text-xs font-bold shrink-0 transition-all active:scale-95 shadow-sm ${
              isDark
                ? 'bg-[#a8f09b] text-[#0b3810] hover:brightness-105'
                : 'bg-[#2e6c31] text-white hover:bg-[#255928]'
            }`}
          >
            {t.pwaInstallBtn}
          </button>
        </div>
      ) : (
        <button
          type="button"
          data-testid="pwa-install-header-btn"
          onClick={handleAction}
          title={t.pwaInstallCardTitle}
          aria-label={t.pwaInstallCardTitle}
          className={`h-10 w-10 sm:w-auto sm:px-3.5 rounded-full active:scale-95 flex items-center justify-center sm:gap-1.5 transition-all border shrink-0 ${
            isDark
              ? 'bg-[#244927] hover:bg-[#2f5c33] text-[#c4fbb8] border-[#a8f09b]/25'
              : 'bg-[#e8f5e9] hover:bg-[#d7eed9] text-[#1b5e20] border-[#2e6c31]/25'
          }`}
        >
          <Download className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline text-xs font-bold whitespace-nowrap">
            {t.pwaInstallBtn}
          </span>
        </button>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
          role="dialog"
          aria-modal="true"
          aria-label={t.pwaIosInstallTitle}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowIOSGuide(false);
            }
          }}
        >
          <div
            className={`w-full max-w-sm rounded-[28px] p-6 shadow-2xl space-y-4 border ${
              isDark
                ? 'bg-[#1e1f23] text-[#e3e2e6] border-white/[0.06]'
                : 'bg-white text-[#191c19] border-black/[0.08]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                    isDark ? 'bg-[#244927] text-[#a8f09b]' : 'bg-[#e8f5e9] text-[#2e6c31]'
                  }`}
                >
                  <Share className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-base leading-tight truncate">{t.pwaIosInstallTitle}</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label={t.aboutUnderstood}
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  isDark
                    ? 'bg-white/[0.04] hover:bg-white/[0.1] text-[#c4c7c5]'
                    : 'bg-black/[0.04] hover:bg-black/[0.08] text-[#575a56]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className={`space-y-2 text-xs leading-relaxed list-decimal list-inside ${isDark ? 'text-[#c4c7c5]' : 'text-[#404943]'}`}>
              <li>{t.pwaIosInstallStep1}</li>
              <li>{t.pwaIosInstallStep2}</li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className={`w-full py-2.5 rounded-full font-bold text-xs transition-all active:scale-95 ${
                isDark
                  ? 'bg-[#a8f09b] text-[#0b3810] hover:brightness-105'
                  : 'bg-[#2e6c31] text-white hover:bg-[#255928]'
              }`}
            >
              {t.aboutUnderstood}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
