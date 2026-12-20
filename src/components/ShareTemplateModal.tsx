import { useEffect, useMemo, useState } from 'react';
import { X, Copy, Check, Download, AlertCircle } from 'lucide-react';
import {
  CustomQrTemplate,
  canFitTemplateInQr,
  serializeTemplateForShare,
  serializeTemplateJson,
} from '../utils/customTemplates';
import { generateQrDataUrl } from '../utils/qrRenderer';
import { saveFileToDevice } from '../utils/nativeFiles';
import { playTapSound, triggerHaptic } from '../utils/audio';
import { Language, TRANSLATIONS } from '../utils/i18n';
import { ThemeMode } from '../utils/theme';
import { getFolderIconByName } from './FolderSelect';

interface ShareTemplateModalProps {
  template: CustomQrTemplate | null;
  onClose: () => void;
  lang?: Language;
  theme?: ThemeMode;
  onShowToast?: (message: string) => void;
}

export function ShareTemplateModal({
  template,
  onClose,
  lang = 'ru',
  theme = 'dark',
  onShowToast,
}: ShareTemplateModalProps) {
  const isDark = theme === 'dark';
  const t = TRANSLATIONS[lang];
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const shareQrPayload = useMemo(
    () => (template ? serializeTemplateForShare(template) : ''),
    [template]
  );
  const jsonText = useMemo(
    () => (template ? serializeTemplateJson(template) : ''),
    [template]
  );
  const fitsInQr = useMemo(
    () => (template ? canFitTemplateInQr(template) : false),
    [template]
  );

  useEffect(() => {
    if (!template || !fitsInQr) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    generateQrDataUrl(shareQrPayload, {
      fgColor: '#000000',
      bgColor: '#ffffff',
      ecc: 'L',
      margin: 2,
      width: 520,
      codeFormat: 'QR_CODE',
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [template, fitsInQr, shareQrPayload]);

  useEffect(() => {
    if (!template) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [template, onClose]);

  if (!template) return null;

  const handleCopyJson = async () => {
    playTapSound();
    try {
      await navigator.clipboard.writeText(jsonText);
      triggerHaptic(15);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onShowToast?.(t.clipboardPermissionDenied);
    }
  };

  const handleDownloadJson = async () => {
    playTapSound();
    const safeName = template.name.replace(/[^\p{L}\p{N}_-]+/gu, '_').replace(/^_+|_+$/g, '') || 'template';
    try {
      const res = await saveFileToDevice({
        fileName: `ectode-template-${safeName}.json`,
        mimeType: 'application/json',
        textContent: jsonText,
      });
      if (res.saved) {
        onShowToast?.(`${t.savedToDownloads} ${res.fileName}`);
      }
    } catch {
      onShowToast?.(t.downloadFailed);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={t.customTplShareTitle}
      onClick={onClose}
    >
      <div
        className={`w-full max-w-md rounded-[28px] p-5 sm:p-6 shadow-2xl border space-y-4 ${
          isDark
            ? 'bg-[#1e1f23] text-[#e3e2e6] border-white/[0.06]'
            : 'bg-white text-[#191c19] border-black/[0.08]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                isDark ? 'bg-[#244927] text-[#a8f09b]' : 'bg-[#e8f5e9] text-[#2e6c31]'
              }`}
            >
              {getFolderIconByName(template.icon, 'w-4 h-4')}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-base leading-tight truncate">{t.customTplShareTitle}</h3>
              <p className={`text-[11px] truncate ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`}>
                {template.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              isDark
                ? 'bg-white/[0.05] hover:bg-white/[0.12] text-[#c4c7c5] hover:text-white'
                : 'bg-black/[0.04] hover:bg-black/[0.09] text-[#575a56] hover:text-[#191c19]'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className={`text-xs ${isDark ? 'text-[#9aa0a6]' : 'text-[#575a56]'}`}>
          {t.customTplShareDesc}
        </p>

        {/* Share QR */}
        <div
          className={`rounded-[24px] p-4 border flex items-center justify-center ${
            isDark ? 'bg-[#1a1b1f] border-white/[0.04]' : 'bg-[#f7f9f5] border-black/[0.06]'
          }`}
        >
          {fitsInQr ? (
            qrDataUrl ? (
              <div className="p-3 bg-white rounded-2xl shadow-md border border-black/10">
                <img
                  src={qrDataUrl}
                  alt={template.name}
                  data-testid="share-template-qr-img"
                  className="w-48 h-48 sm:w-56 sm:h-56 object-contain image-rendering-pixelated"
                />
              </div>
            ) : (
              <div className="w-48 h-48 flex items-center justify-center">
                <div
                  className={`w-7 h-7 border-3 ${
                    isDark ? 'border-[#a8f09b]' : 'border-[#2e6c31]'
                  } border-t-transparent rounded-full animate-spin`}
                />
              </div>
            )
          ) : (
            <div className="flex items-start gap-2.5 text-xs p-2">
              <AlertCircle className={`w-4 h-4 shrink-0 mt-0.5 ${isDark ? 'text-[#ffdcc2]' : 'text-[#b45309]'}`} />
              <span>{t.customTplQrTooLarge}</span>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            data-testid="share-template-copy-json"
            onClick={handleCopyJson}
            className={`min-h-[44px] py-2.5 px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-95 ${
              isDark
                ? 'bg-[#244927] hover:bg-[#2f5c33] text-[#c4fbb8]'
                : 'bg-[#e8f5e9] hover:bg-[#d7eed9] text-[#1b5e20]'
            }`}
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? t.customTplCopiedJson : t.customTplCopyJsonBtn}</span>
          </button>

          <button
            type="button"
            data-testid="share-template-download-json"
            onClick={handleDownloadJson}
            className={`min-h-[44px] py-2.5 px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 border transition-colors active:scale-95 ${
              isDark
                ? 'bg-[#282a2f] hover:bg-[#33353a] text-[#e3e2e6] border-white/[0.06]'
                : 'bg-[#eef1ec] hover:bg-[#e2e6df] text-[#191c19] border-black/[0.08]'
            }`}
          >
            <Download className="w-4 h-4" />
            <span>{t.customTplDownloadJsonBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
