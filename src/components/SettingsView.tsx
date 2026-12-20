import { useState } from 'react';
import {
  Moon,
  Sun,
  Globe2,
  Volume2,
  VolumeX,
  Vibrate,
  Download,
  Upload,
  QrCode,
  Check,
  Info,
  AlertCircle,
  AlertTriangle,
  Github,
  ExternalLink,
  Hash,
  Camera,
  Monitor,
  Pin,
  Sparkles,
} from 'lucide-react';
import {
  GITHUB_ISSUES_URL,
  GITHUB_REPO_URL,
  LANGUAGE_OPTIONS,
  Language,
  TRANSLATIONS,
  getLanguageMeta,
  shouldShowAiTranslationNotice,
} from '../utils/i18n';
import { isNativeLinkPlatform, openExternalUrl } from '../utils/nativeLinks';
import { ThemeMode } from '../utils/theme';
import { DownloadImageFormat, DOWNLOAD_IMAGE_FORMATS } from '../utils/qrLogic';
import { parseBackupPayload, type CustomQrTemplate } from '../utils/customTemplates';
import {
  isHapticSupportedPlatform,
  playTapSound,
  setAudioPreferences,
  triggerHaptic,
} from '../utils/audio';
import {
  isQuickTilesNativePlatform,
  requestPinQuickTile,
  buildTilePinOutcomeMessage,
  type QuickActionType,
} from '../utils/quickActions';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  lang: Language;
  onLanguageChange: (newLang: Language) => void;
  theme: ThemeMode;
  onThemeChange: (newTheme: ThemeMode) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  hapticEnabled: boolean;
  onToggleHaptic: () => void;
  showGalleryBadge: boolean;
  onToggleGalleryBadge: () => void;
  showWarnings: boolean;
  onToggleShowWarnings: () => void;
  downloadFormat: DownloadImageFormat;
  onDownloadFormatChange: (format: DownloadImageFormat) => void;
  onExportBackup: () => void;
  onImportBackup: (items: any[], customTemplates?: CustomQrTemplate[]) => void;
  onOpenAbout: () => void;
  onShowToast?: (message: string) => void;
}

export function SettingsView({
  lang,
  onLanguageChange,
  theme,
  onThemeChange,
  soundEnabled,
  onToggleSound,
  hapticEnabled,
  onToggleHaptic,
  showGalleryBadge,
  onToggleGalleryBadge,
  showWarnings,
  onToggleShowWarnings,
  downloadFormat,
  onDownloadFormatChange,
  onExportBackup,
  onImportBackup,
  onOpenAbout,
  onShowToast,
}: SettingsViewProps) {
  const t = TRANSLATIONS[lang];
  const [importError, setImportError] = useState<string | null>(null);
  const [pinningTile, setPinningTile] = useState<QuickActionType | null>(null);
  const isNativeAndroid = isQuickTilesNativePlatform();
  const showHapticSetting = isHapticSupportedPlatform();

  const handlePinQuickTile = async (tile: QuickActionType) => {
    playTapSound();
    triggerHaptic(15);
    setPinningTile(tile);
    try {
      const status = await requestPinQuickTile(tile);
      onShowToast?.(buildTilePinOutcomeMessage(status, lang));
    } finally {
      setPinningTile(null);
    }
  };

  const handleLangSelect = (selectedLang: Language) => {
    playTapSound();
    triggerHaptic(15);
    onLanguageChange(selectedLang);
  };

  const handleThemeSelect = (selectedTheme: ThemeMode) => {
    playTapSound();
    triggerHaptic(15);
    onThemeChange(selectedTheme);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const parsed = JSON.parse(evt.target?.result as string);
        const backup = parseBackupPayload(parsed);
        if (backup) {
          setImportError(null);
          onImportBackup(backup.items, backup.customTemplates);
        } else {
          setImportError(t.backupError);
        }
      } catch {
        setImportError(t.backupError);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const isDark = theme === 'dark';
  const activeLangMeta = getLanguageMeta(lang);
  const showAiTranslationNotice = shouldShowAiTranslationNotice(lang);

  const openGitHubUrl = (url: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!isNativeLinkPlatform()) return;
    e.preventDefault();
    playTapSound();
    void openExternalUrl(url, { mode: 'system' });
  };

  return (
    <div className="flex flex-col h-full w-full max-w-xl mx-auto px-4 py-2 space-y-4">
      {/* Settings Header Card */}
      <div className={`rounded-[28px] p-5 shadow-xl transition-colors duration-200 border ${
        isDark ? 'bg-[#1e1f23] border-white/[0.04]' : 'bg-white border-black/[0.06] shadow-sm'
      }`}>
        <div className="flex items-center gap-3">
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
            isDark ? 'bg-[#244927] text-[#a8f09b]' : 'bg-[#e8f5e9] text-[#2e6c31]'
          }`}>
            <QrCode className="w-6 h-6" />
          </div>

          <div>
            <h2 className="text-lg font-black tracking-tight">
              {t.settingsTitle}
            </h2>
            <p className={`text-xs ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`}>
              {t.settingsSubtitle}
            </p>
          </div>
        </div>
      </div>

      {/* 1. Theme Section (Light / Dark Theme) */}
      <div className={`rounded-[28px] p-5 shadow-xl transition-colors duration-200 border space-y-3.5 ${
        isDark ? 'bg-[#1e1f23] border-white/[0.04]' : 'bg-white border-black/[0.06] shadow-sm'
      }`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${isDark ? 'bg-[#a8f09b]' : 'bg-[#2e6c31]'}`} />
            <h3 className="font-bold text-sm tracking-tight">
              {t.themeLabel}
            </h3>
          </div>
          <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
            isDark ? 'bg-[#282a2f] text-[#c4c7c5]' : 'bg-[#e9ece5] text-[#575a56]'
          }`}>
            {isDark ? t.themeDark : t.themeLight}
          </span>
        </div>

        {/* Material 3 Segmented Theme Cards */}
        <div className="grid grid-cols-2 gap-3">
          {/* Dark Theme Card */}
          <button
            type="button"
            onClick={() => handleThemeSelect('dark')}
            className={`p-4 rounded-[22px] flex flex-col items-start gap-2.5 transition-all text-left border ${
              isDark
                ? 'bg-[#244927]/60 border-[#a8f09b] text-[#e3e2e6] shadow-md ring-1 ring-[#a8f09b]'
                : 'bg-[#f2f4ef] border-transparent text-[#575a56] hover:bg-[#eaece6]'
            }`}
          >
            <div className="flex items-center justify-between w-full">
              <div className={`w-9 h-9 rounded-full flex items-center justify-center ${
                isDark ? 'bg-[#a8f09b] text-[#0b3810]' : 'bg-white text-[#191c19]'
              }`}>
                <Moon className="w-5 h-5" />
              </div>
              {isDark && <Check className="w-4 h-4 text-[#a8f09b]" />}
            </div>

            <div>
              <div className="font-bold text-sm leading-tight">
                {t.themeDark}
              </div>
              <p className={`text-[10px] mt-0.5 ${isDark ? 'text-[#c4fbb8]' : 'text-[#8e918f]'}`}>
                {t.themeDarkDesc}
              </p>
            </div>
          </button>

          {/* Light Theme Card */}
          <button
            type="button"
            onClick={() => handleThemeSelect('light')}
            className={`p-4 rounded-[22px] flex flex-col items-start gap-2.5 transition-all text-left border ${
              !isDark
                ? 'bg-[#e8f5e9] border-[#2e6c31] text-[#191c19] shadow-md ring-1 ring-[#2e6c31]'
                : 'bg-[#282a2f] border-transparent text-[#8e918f] hover:bg-[#33353a]'
            }`}
          >
            <div className="flex items-center justify-between w-full">
              <div className={`w-9 h-9 rounded-full flex items-center justify-center ${
                !isDark ? 'bg-[#2e6c31] text-white' : 'bg-[#1e1f23] text-[#e3e2e6]'
              }`}>
                <Sun className="w-5 h-5" />
              </div>
              {!isDark && <Check className="w-4 h-4 text-[#2e6c31]" />}
            </div>

            <div>
              <div className="font-bold text-sm leading-tight">
                {t.themeLight}
              </div>
              <p className={`text-[10px] mt-0.5 ${!isDark ? 'text-[#2e6c31]' : 'text-[#8e918f]'}`}>
                {t.themeLightDesc}
              </p>
            </div>
          </button>
        </div>

        {/* Gallery Counter Badge Toggle */}
        <div className={`flex items-center justify-between py-1 pt-3 border-t ${
          isDark ? 'border-white/[0.04]' : 'border-black/[0.06]'
        }`}>
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-full flex items-center justify-center ${
              showGalleryBadge
                ? isDark ? 'bg-[#244927] text-[#a8f09b]' : 'bg-[#e8f5e9] text-[#2e6c31]'
                : isDark ? 'bg-[#282a2f] text-[#8e918f]' : 'bg-[#e9ece5] text-[#575a56]'
            }`}>
              <Hash className="w-4 h-4" />
            </div>
            <div>
              <div className="font-semibold text-xs leading-tight">
                {t.galleryBadgeTitle}
              </div>
              <p className={`text-[10px] mt-0.5 ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`}>
                {t.galleryBadgeDesc}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onToggleGalleryBadge();
            }}
            className={`w-12 h-7 rounded-full transition-colors relative p-1 ${
              showGalleryBadge
                ? isDark ? 'bg-[#a8f09b]' : 'bg-[#2e6c31]'
                : isDark ? 'bg-[#33353a]' : 'bg-[#e0e4dd]'
            }`}
            aria-label={t.galleryBadgeTitle}
            aria-pressed={showGalleryBadge}
          >
            <div
              className={`w-5 h-5 rounded-full transition-transform ${
                showGalleryBadge
                  ? isDark ? 'translate-x-5 bg-[#0b3810]' : 'translate-x-5 bg-white'
                  : 'translate-x-0 bg-white'
              }`}
            />
          </button>
        </div>

        {/* Show Warnings Toggle */}
        <div className={`flex items-center justify-between py-1 pt-3 border-t ${
          isDark ? 'border-white/[0.04]' : 'border-black/[0.06]'
        }`}>
          <div className="flex items-center gap-3 pr-2">
            <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
              showWarnings
                ? isDark ? 'bg-[#244927] text-[#a8f09b]' : 'bg-[#e8f5e9] text-[#2e6c31]'
                : isDark ? 'bg-[#282a2f] text-[#8e918f]' : 'bg-[#e9ece5] text-[#575a56]'
            }`}>
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <div className="font-semibold text-xs leading-tight">
                {t.showWarningsTitle}
              </div>
              <p className={`text-[10px] mt-0.5 ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`}>
                {t.showWarningsDesc}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="toggle-show-warnings"
            onClick={() => {
              playTapSound();
              onToggleShowWarnings();
            }}
            className={`w-12 h-7 rounded-full transition-colors relative p-1 shrink-0 ${
              showWarnings
                ? isDark ? 'bg-[#a8f09b]' : 'bg-[#2e6c31]'
                : isDark ? 'bg-[#33353a]' : 'bg-[#e0e4dd]'
            }`}
            aria-label={t.showWarningsTitle}
            aria-pressed={showWarnings}
          >
            <div
              className={`w-5 h-5 rounded-full transition-transform ${
                showWarnings
                  ? isDark ? 'translate-x-5 bg-[#0b3810]' : 'translate-x-5 bg-white'
                  : 'translate-x-0 bg-white'
              }`}
            />
          </button>
        </div>
      </div>

      {/* 2. Language Section (Language Switcher) */}
      <div className={`rounded-[28px] p-5 shadow-xl transition-colors duration-200 border space-y-3.5 ${
        isDark ? 'bg-[#1e1f23] border-white/[0.04]' : 'bg-white border-black/[0.06] shadow-sm'
      }`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Globe2 className={`w-4 h-4 shrink-0 ${isDark ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
            <h3 className="font-bold text-sm tracking-tight truncate">
              {t.languageSection}
            </h3>
          </div>
          <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full shrink-0 ${
            isDark ? 'bg-[#282a2f] text-[#c4c7c5]' : 'bg-[#e9ece5] text-[#575a56]'
          }`}>
            {activeLangMeta.shortCode} • {activeLangMeta.nativeName}
          </span>
        </div>

        {/* Material 3 Multi-Language Grid */}
        <div
          role="radiogroup"
          aria-label={t.languageSection}
          className="grid grid-cols-2 gap-2"
        >
          {LANGUAGE_OPTIONS.map((option) => {
            const isSelected = lang === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                data-testid={`lang-option-${option.id}`}
                onClick={() => handleLangSelect(option.id)}
                className={`py-2.5 px-3 rounded-2xl text-xs font-bold transition-all flex items-center justify-between gap-2 border ${
                  isSelected
                    ? isDark
                      ? 'bg-[#394738] border-[#a8f09b]/50 text-[#a8f09b] shadow-sm'
                      : 'bg-[#e8f5e9] border-[#2e6c31]/40 text-[#1b5e20] shadow-sm'
                    : isDark
                      ? 'bg-[#282a2f] border-white/[0.04] text-[#c4c7c5] hover:bg-[#33353a] hover:text-[#e3e2e6]'
                      : 'bg-[#f2f4ef] border-black/[0.05] text-[#404943] hover:bg-[#eaece6] hover:text-[#191c19]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md leading-none shrink-0 ${
                      isSelected
                        ? isDark
                          ? 'bg-[#a8f09b]/20 text-[#a8f09b]'
                          : 'bg-[#2e6c31]/15 text-[#1b5e20]'
                        : isDark
                          ? 'bg-[#1a1b1f] text-[#8e918f]'
                          : 'bg-white text-[#575a56]'
                    }`}
                  >
                    {option.shortCode}
                  </span>
                  <span className="truncate">{option.nativeName}</span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {option.isAiTranslated && (
                    <span
                      className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-md leading-none ${
                        isSelected
                          ? isDark
                            ? 'bg-[#a8f09b]/15 text-[#c4fbb8]'
                            : 'bg-[#2e6c31]/10 text-[#2e6c31]'
                          : isDark
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {t.aiTranslationBadge}
                    </span>
                  )}
                  {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                </div>
              </button>
            );
          })}
        </div>

        {/* AI Translation Remark + Issues Link (only shown for AI-translated languages) */}
        {showAiTranslationNotice && (
          <div
            data-testid="ai-translation-notice"
            className={`p-3.5 rounded-2xl border space-y-2.5 ${
              isDark
                ? 'bg-[#282a2f]/75 border-amber-400/20 text-[#c4c7c5]'
                : 'bg-[#fffbeb] border-amber-300/70 text-[#404943]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <Sparkles
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  isDark ? 'text-amber-300' : 'text-amber-700'
                }`}
              />
              <div className="space-y-1 min-w-0">
                <div
                  className={`text-xs font-bold leading-tight ${
                    isDark ? 'text-[#e3e2e6]' : 'text-[#191c19]'
                  }`}
                >
                  {t.aiTranslationNoticeTitle}
                </div>
                <p className="text-[11px] leading-relaxed">
                  {t.aiTranslationNoticeDesc}
                </p>
              </div>
            </div>

            <a
              href={GITHUB_ISSUES_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={openGitHubUrl(GITHUB_ISSUES_URL)}
              data-testid="ai-translation-issues-link"
              className={`w-full py-2 px-3 rounded-xl text-[11px] font-bold flex items-center justify-between gap-2 transition-colors border ${
                isDark
                  ? 'bg-[#1a1b1f] hover:bg-[#1e1f23] border-white/[0.06] text-[#a8f09b]'
                  : 'bg-white hover:bg-[#f2f4ef] border-amber-300/60 text-[#2e6c31]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0 truncate">
                <Github className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t.aiTranslationRepoCta}</span>
              </span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" />
            </a>
          </div>
        )}
      </div>

      {/* 2.5. Default Download Format Section */}
      <div className={`rounded-[28px] p-5 shadow-xl transition-colors duration-200 border space-y-3.5 ${
        isDark ? 'bg-[#1e1f23] border-white/[0.04]' : 'bg-white border-black/[0.06] shadow-sm'
      }`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Download className={`w-4 h-4 shrink-0 ${isDark ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
            <h3 className="font-bold text-sm tracking-tight truncate">
              {t.downloadFormatLabel}
            </h3>
          </div>
          <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full shrink-0 ${
            isDark ? 'bg-[#282a2f] text-[#c4c7c5]' : 'bg-[#e9ece5] text-[#575a56]'
          }`}>
            {downloadFormat.toUpperCase()}
          </span>
        </div>

        <div
          role="radiogroup"
          aria-label={t.downloadFormatLabel}
          className={`p-1 rounded-full flex gap-1 border ${
            isDark ? 'bg-[#121316] border-white/[0.04]' : 'bg-[#f2f4ef] border-black/[0.04]'
          }`}
        >
          {DOWNLOAD_IMAGE_FORMATS.map((fmt) => {
            const isSelected = downloadFormat === fmt;
            const label =
              fmt === 'png'
                ? t.downloadPng
                : fmt === 'svg'
                  ? t.downloadSvg
                  : t.downloadJpeg;

            return (
              <button
                key={fmt}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => {
                  playTapSound();
                  triggerHaptic(15);
                  onDownloadFormatChange(fmt);
                }}
                className={`flex-1 py-2.5 px-3 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  isSelected
                    ? isDark
                      ? 'bg-[#394738] text-[#a8f09b] shadow-sm'
                      : 'bg-white text-[#2e6c31] shadow-sm'
                    : isDark
                      ? 'text-[#8e918f] hover:text-[#e3e2e6]'
                      : 'text-[#575a56] hover:text-[#191c19]'
                }`}
              >
                <span>{label}</span>
                {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>

        <p className={`text-[11px] leading-relaxed ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`}>
          {t.downloadFormatDesc}
        </p>
      </div>

      {/* 3. Feedback: Sound & Haptics */}
      <div className={`rounded-[28px] p-5 shadow-xl transition-colors duration-200 border space-y-3 ${
        isDark ? 'bg-[#1e1f23] border-white/[0.04]' : 'bg-white border-black/[0.06] shadow-sm'
      }`}>
        <h3 className="font-bold text-sm tracking-tight mb-1">
          {t.feedbackSection}
        </h3>

        {/* Sound Toggle */}
        <div className="flex items-center justify-between py-1">
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-full flex items-center justify-center ${
              soundEnabled
                ? isDark ? 'bg-[#244927] text-[#a8f09b]' : 'bg-[#e8f5e9] text-[#2e6c31]'
                : isDark ? 'bg-[#282a2f] text-[#8e918f]' : 'bg-[#e9ece5] text-[#575a56]'
            }`}>
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </div>
            <div>
              <div className="font-semibold text-xs leading-tight">
                {t.soundTitle}
              </div>
              <p className={`text-[10px] mt-0.5 ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`}>
                {t.soundDesc}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !soundEnabled;
              setAudioPreferences({ soundEnabled: next });
              onToggleSound();
              if (next) {
                playTapSound();
              } else {
                triggerHaptic(12);
              }
            }}
            className={`w-12 h-7 rounded-full transition-colors relative p-1 ${
              soundEnabled
                ? isDark ? 'bg-[#a8f09b]' : 'bg-[#2e6c31]'
                : isDark ? 'bg-[#33353a]' : 'bg-[#e0e4dd]'
            }`}
            aria-label={t.soundTitle}
            aria-pressed={soundEnabled}
          >
            <div
              className={`w-5 h-5 rounded-full transition-transform ${
                soundEnabled
                  ? isDark ? 'translate-x-5 bg-[#0b3810]' : 'translate-x-5 bg-white'
                  : 'translate-x-0 bg-white'
              }`}
            />
          </button>
        </div>

        {/* Haptic Toggle (Native Android only; hidden in browser version) */}
        {showHapticSetting && (
          <div
            data-testid="haptic-setting-row"
            className={`flex items-center justify-between py-1 pt-2 border-t ${
              isDark ? 'border-white/[0.04]' : 'border-black/[0.06]'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className={`w-9 h-9 rounded-full flex items-center justify-center ${
                hapticEnabled
                  ? isDark ? 'bg-[#244927] text-[#a8f09b]' : 'bg-[#e8f5e9] text-[#2e6c31]'
                  : isDark ? 'bg-[#282a2f] text-[#8e918f]' : 'bg-[#e9ece5] text-[#575a56]'
              }`}>
                <Vibrate className="w-4 h-4" />
              </div>
              <div>
                <div className="font-semibold text-xs leading-tight">
                  {t.hapticTitle}
                </div>
                <p className={`text-[10px] mt-0.5 ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`}>
                  {t.hapticDesc}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !hapticEnabled;
                setAudioPreferences({ hapticEnabled: next });
                onToggleHaptic();
                playTapSound();
              }}
              className={`w-12 h-7 rounded-full transition-colors relative p-1 ${
                hapticEnabled
                  ? isDark ? 'bg-[#a8f09b]' : 'bg-[#2e6c31]'
                  : isDark ? 'bg-[#33353a]' : 'bg-[#e0e4dd]'
              }`}
              aria-label={t.hapticTitle}
              aria-pressed={hapticEnabled}
            >
              <div
                className={`w-5 h-5 rounded-full transition-transform ${
                  hapticEnabled
                    ? isDark ? 'translate-x-5 bg-[#0b3810]' : 'translate-x-5 bg-white'
                    : 'translate-x-0 bg-white'
                }`}
              />
            </button>
          </div>
        )}
      </div>

      {/* 4. Data Management: Backup & Restore */}
      <div className={`rounded-[28px] p-5 shadow-xl transition-colors duration-200 border space-y-3 ${
        isDark ? 'bg-[#1e1f23] border-white/[0.04]' : 'bg-white border-black/[0.06] shadow-sm'
      }`}>
        <h3 className="font-bold text-sm tracking-tight mb-1">
          {t.dataSection}
        </h3>

        {/* Download Backup */}
        <button
          type="button"
          onClick={() => {
            playTapSound();
            onExportBackup();
          }}
          className={`w-full p-3.5 rounded-2xl flex items-center justify-between transition-colors ${
            isDark ? 'bg-[#282a2f] hover:bg-[#33353a]' : 'bg-[#f2f4ef] hover:bg-[#eaece6]'
          }`}
        >
          <div className="flex items-center gap-3">
            <Download className={`w-4 h-4 ${isDark ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
            <div className="text-left">
              <div className="text-xs font-semibold">{t.backupDataTitle}</div>
              <p className={`text-[10px] ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`}>
                {t.backupDataDesc}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-[#8e918f]">JSON</span>
        </button>

        {/* Restore Backup */}
        <label className={`w-full p-3.5 rounded-2xl flex items-center justify-between transition-colors cursor-pointer ${
          isDark ? 'bg-[#282a2f] hover:bg-[#33353a]' : 'bg-[#f2f4ef] hover:bg-[#eaece6]'
        }`}>
          <div className="flex items-center gap-3">
            <Upload className={`w-4 h-4 ${isDark ? 'text-[#a8c7fa]' : 'text-[#1d4ed8]'}`} />
            <div className="text-left">
              <div className="text-xs font-semibold">{t.restoreDataTitle}</div>
              <p className={`text-[10px] ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`}>
                {t.restoreDataDesc}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-[#8e918f]">JSON</span>
          <input
            type="file"
            accept=".json"
            onChange={handleFileImport}
            className="hidden"
          />
        </label>

        {importError && (
          <div className={`p-3 rounded-2xl text-xs flex items-center gap-2 border ${
            isDark
              ? 'bg-[#371e1d] text-[#ffdad6] border-[#ffb4ab]/20'
              : 'bg-[#fde8e8] text-[#690005] border-[#b3261e]/20'
          }`}>
            <AlertCircle className={`w-4 h-4 shrink-0 ${isDark ? 'text-[#ffb4ab]' : 'text-[#b3261e]'}`} />
            <span>{importError}</span>
          </div>
        )}
      </div>

      {/* 4.5. Android Quick Settings Tiles */}
      {isNativeAndroid && (
        <div className={`rounded-[28px] p-5 shadow-xl transition-colors duration-200 border space-y-3 ${
          isDark ? 'bg-[#1e1f23] border-white/[0.04]' : 'bg-white border-black/[0.06] shadow-sm'
        }`}>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Pin className={`w-4 h-4 ${isDark ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
              <h3 className="font-bold text-sm tracking-tight">
                {t.quickTilesSection}
              </h3>
            </div>
            <p className={`text-[11px] leading-relaxed ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`}>
              {t.quickTilesDesc}
            </p>
          </div>

          <div className="space-y-2.5">
            <div className={`p-3.5 rounded-2xl flex items-center justify-between gap-3 ${
              isDark ? 'bg-[#282a2f]' : 'bg-[#f2f4ef]'
            }`}>
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                  isDark ? 'bg-[#244927] text-[#a8f09b]' : 'bg-[#e8f5e9] text-[#2e6c31]'
                }`}>
                  <Camera className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{t.pinCameraTileTitle}</div>
                  <p className={`text-[10px] leading-snug ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`}>
                    {t.pinCameraTileDesc}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={pinningTile !== null}
                onClick={() => void handlePinQuickTile('camera')}
                className={`px-3.5 py-2 rounded-full text-xs font-bold shrink-0 transition-all active:scale-95 ${
                  isDark
                    ? 'bg-[#a8f09b] text-[#0b3810] hover:brightness-105'
                    : 'bg-[#2e6c31] text-white hover:bg-[#255928]'
                }`}
              >
                {t.pinTileBtn}
              </button>
            </div>

            <div className={`p-3.5 rounded-2xl flex items-center justify-between gap-3 ${
              isDark ? 'bg-[#282a2f]' : 'bg-[#f2f4ef]'
            }`}>
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                  isDark ? 'bg-[#244927] text-[#a8f09b]' : 'bg-[#e8f5e9] text-[#2e6c31]'
                }`}>
                  <Monitor className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{t.pinScreenTileTitle}</div>
                  <p className={`text-[10px] leading-snug ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`}>
                    {t.pinScreenTileDesc}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={pinningTile !== null}
                onClick={() => void handlePinQuickTile('screen')}
                className={`px-3.5 py-2 rounded-full text-xs font-bold shrink-0 transition-all active:scale-95 ${
                  isDark
                    ? 'bg-[#a8f09b] text-[#0b3810] hover:brightness-105'
                    : 'bg-[#2e6c31] text-white hover:bg-[#255928]'
                }`}
              >
                {t.pinTileBtn}
              </button>
            </div>
          </div>

          <p className={`text-[10px] leading-relaxed ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`}>
            {t.quickTilesManualHint}
          </p>
        </div>
      )}

      {/* 4.8. Install Web App (PWA) */}
      <PWAInstallButton lang={lang} theme={theme} variant="card" />

      {/* 5. App Info Card */}
      <div className={`rounded-[28px] p-5 shadow-xl transition-colors duration-200 border space-y-3 ${
        isDark ? 'bg-[#1e1f23] border-white/[0.04]' : 'bg-white border-black/[0.06] shadow-sm'
      }`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Info className={`w-5 h-5 ${isDark ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
            <div>
              <div className="text-xs font-bold">
                Ectode • {t.appVersion} 1.7.0
              </div>
              <p className={`text-[10px] ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`}>
                Offline First • Private
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onOpenAbout();
            }}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-colors shrink-0 ${
              isDark
                ? 'bg-[#282a2f] hover:bg-[#33353a] text-[#e3e2e6]'
                : 'bg-[#e9ece5] hover:bg-[#dfe3db] text-[#191c19]'
            }`}
          >
            {t.aboutApp}
          </button>
        </div>

        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={openGitHubUrl(GITHUB_REPO_URL)}
          className={`w-full p-3 rounded-2xl flex items-center justify-between gap-2 transition-colors border ${
            isDark
              ? 'bg-[#282a2f] hover:bg-[#33353a] border-white/[0.04] text-[#e3e2e6]'
              : 'bg-[#f2f4ef] hover:bg-[#eaece6] border-black/[0.05] text-[#191c19]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Github className={`w-4 h-4 shrink-0 ${isDark ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
            <div className="min-w-0">
              <div className="text-xs font-semibold leading-tight">{t.githubRepoTitle}</div>
              <div className={`text-[11px] truncate ${isDark ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`}>
                https://github.com/RaspingMango/Ectode
              </div>
            </div>
          </div>
          <ExternalLink className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`} />
        </a>
      </div>
    </div>
  );
}
