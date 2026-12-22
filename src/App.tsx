import { useState, useEffect, useRef, useCallback } from 'react';
import {
  ScanLine,
  Image as GalleryIcon,
  PlusCircle,
  Volume2,
  VolumeX,
  Sparkles,
  Smartphone,
  Info,
  X,
  QrCode,
  Settings as SettingsIcon,
  Github,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';
import { ScannerView } from './components/ScannerView';
import { GalleryView } from './components/GalleryView';
import { GeneratorView } from './components/GeneratorView';
import { SettingsView } from './components/SettingsView';
import { CleanQrModal } from './components/CleanQrModal';
import { FolderModal } from './components/FolderModal';
import { TurnstileModal } from './components/TurnstileModal';
import {
  CodeFormat,
  DownloadImageFormat,
  StoredQrItem,
  Folder,
  mergeDemoItems,
  stripDemoItems,
  reorderFolders,
} from './utils/qrLogic';
import type { CodeEditorDraft } from './utils/codeEditor';
import {
  CustomQrTemplate,
  loadCustomTemplates,
  reorderCustomTemplates,
  saveCustomTemplates,
  serializeBackupPayload,
} from './utils/customTemplates';
import {
  SEED_ITEMS,
  loadStoredQrItems,
  saveStoredQrItems,
  loadStoredFolders,
  saveStoredFolders,
  loadDemoMode,
  saveDemoMode,
  loadShowGalleryBadge,
  saveShowGalleryBadge,
  loadDownloadFormat,
  saveDownloadFormat,
  loadSoundEnabled,
  saveSoundEnabled,
  loadHapticEnabled,
  saveHapticEnabled,
  loadShowWarnings,
  saveShowWarnings,
  shouldPromptLeaveWarning,
} from './utils/storage';
import {
  playScanSuccessSound,
  playTapSound,
  setAudioPreferences,
  triggerHaptic,
} from './utils/audio';
import { saveFileToDevice } from './utils/nativeFiles';
import {
  addQuickActionListener,
  consumePendingQuickAction,
  isQuickTilesNativePlatform,
  resolveQuickActionFromSearch,
  resolveScannerModeFromQuickAction,
  resolveTabFromQuickAction,
  type QuickActionRequest,
  type QuickActionType,
} from './utils/quickActions';
import {
  addScreenCodeDetectedListener,
  consumePendingScreenDetection,
  isNativeScreenCapturePlatform,
  mapNativeCodeFormat,
  mapNativeErrorCorrectionLevel,
  shouldAcceptDetectedCode,
  type ScreenCaptureDetection,
} from './utils/screenCapture';
import { normalizeScannedPayloadText } from './utils/qrScanner';
import { normalizeOptionalQrEcc, type QrErrorCorrectionLevel } from './utils/qrStyle';
import { shouldSuspendCamera } from './utils/nativeCamera';
import { isNativeLinkPlatform, openExternalUrl } from './utils/nativeLinks';
import { isTurnstileSupportedPlatform } from './utils/brightness';
import { Language, TRANSLATIONS, getInitialLanguage, saveLanguagePreference } from './utils/i18n';
import { ThemeMode, getInitialTheme, applyTheme } from './utils/theme';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWA_OFFLINE_READY_EVENT } from './utils/pwa';

type AppTab = 'scanner' | 'gallery' | 'generator' | 'settings';

export default function App() {
  const [lang, setLang] = useState<Language>(() => getInitialLanguage());
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  const [activeTab, setActiveTab] = useState<AppTab>('scanner');
  const [items, setItems] = useState<StoredQrItem[]>(() => loadStoredQrItems());
  const [folders, setFolders] = useState<Folder[]>(() => loadStoredFolders());
  const [customTemplates, setCustomTemplates] = useState<CustomQrTemplate[]>(() => loadCustomTemplates());
  const [pendingCustomTemplateId, setPendingCustomTemplateId] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState<boolean>(() => loadDemoMode());
  const [showGalleryBadge, setShowGalleryBadge] = useState<boolean>(() => loadShowGalleryBadge());
  const [showWarnings, setShowWarnings] = useState<boolean>(() => loadShowWarnings());
  const [downloadFormat, setDownloadFormat] = useState<DownloadImageFormat>(() => loadDownloadFormat());
  const [hapticEnabled, setHapticEnabled] = useState<boolean>(() => {
    const initial = loadHapticEnabled();
    setAudioPreferences({ hapticEnabled: initial });
    return initial;
  });

  const t = TRANSLATIONS[lang];

  // Modal states
  const [cleanModalOpen, setCleanModalOpen] = useState(false);
  const [scannedRawContent, setScannedRawContent] = useState<string>('');
  const [scannedFormat, setScannedFormat] = useState<CodeFormat>('QR_CODE');
  const [scannedEcc, setScannedEcc] = useState<QrErrorCorrectionLevel | undefined>(undefined);
  const [scannedSource, setScannedSource] = useState<'camera' | 'screen' | 'file' | 'generated'>('camera');
  const [selectedItemForModal, setSelectedItemForModal] = useState<StoredQrItem | null>(null);

  // Code editor draft state (from CleanQrModal "Edit" button)
  const [editingDraft, setEditingDraft] = useState<CodeEditorDraft | null>(null);
  const [editorSessionKey, setEditorSessionKey] = useState<number>(0);
  const [editReturnTab, setEditReturnTab] = useState<AppTab>('scanner');
  const [unsavedLeaveModalOpen, setUnsavedLeaveModalOpen] = useState(false);
  const [dontShowLeaveWarningAgain, setDontShowLeaveWarningAgain] = useState(false);
  const generatorDirtyRef = useRef(false);
  const generatorSaveRef = useRef<(() => boolean) | null>(null);
  const pendingLeaveActionRef = useRef<(() => void) | null>(null);

  // Turnstile quick view modal
  const [turnstileModalOpen, setTurnstileModalOpen] = useState(false);
  const [turnstileTarget, setTurnstileTarget] = useState<StoredQrItem | null>(null);

  // Folder creator / editor modal
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);

  // Sound FX toggle
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    const initial = loadSoundEnabled();
    setAudioPreferences({ soundEnabled: initial });
    return initial;
  });

  // About modal
  const [aboutOpen, setAboutOpen] = useState(false);

  // Non-blocking status toast (replaces window.alert)
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [quickActionRequest, setQuickActionRequest] = useState<QuickActionRequest | null>(null);
  const logoTapCountRef = useRef(0);
  const logoTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const quickActionNonceRef = useRef(0);
  const lastScreenDetectionRef = useRef<{ key: string | null; at: number }>({ key: null, at: 0 });

  // Save items and folders on change
  useEffect(() => {
    saveStoredQrItems(items);
  }, [items]);

  useEffect(() => {
    saveStoredFolders(folders);
  }, [folders]);

  useEffect(() => {
    saveCustomTemplates(customTemplates);
  }, [customTemplates]);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    saveSoundEnabled(soundEnabled);
    setAudioPreferences({ soundEnabled });
  }, [soundEnabled]);

  useEffect(() => {
    saveHapticEnabled(hapticEnabled);
    setAudioPreferences({ hapticEnabled });
  }, [hapticEnabled]);

  useEffect(() => {
    return () => {
      if (logoTapTimerRef.current) clearTimeout(logoTapTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!unsavedLeaveModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        pendingLeaveActionRef.current = null;
        setUnsavedLeaveModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [unsavedLeaveModalOpen]);

  useEffect(() => {
    const applyQuickAction = (action: QuickActionType) => {
      const targetTab = resolveTabFromQuickAction(action);
      const scannerMode = resolveScannerModeFromQuickAction(action);
      quickActionNonceRef.current += 1;
      generatorDirtyRef.current = false;
      pendingLeaveActionRef.current = null;
      setUnsavedLeaveModalOpen(false);
      setCleanModalOpen(false);
      setTurnstileModalOpen(false);
      setFolderModalOpen(false);
      setAboutOpen(false);
      if (action === 'generator') {
        setEditingDraft(null);
      }
      setActiveTab(targetTab);
      if (scannerMode) {
        setQuickActionRequest({ action: scannerMode, nonce: quickActionNonceRef.current });
      } else {
        setQuickActionRequest(null);
      }
    };

    const urlAction = resolveQuickActionFromSearch(window.location.search);
    if (urlAction) {
      applyQuickAction(urlAction);
      try {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('tab');
        cleanUrl.searchParams.delete('shortcut');
        cleanUrl.searchParams.delete('action');
        window.history.replaceState({}, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
      } catch {
        // Ignore history errors in restricted environments
      }
    }

    if (!isQuickTilesNativePlatform()) return;
    let disposed = false;
    let listenerHandle: { remove: () => Promise<void> } | null = null;

    const triggerAction = (action: QuickActionType) => {
      if (disposed) return;
      applyQuickAction(action);
    };

    const checkPending = async () => {
      const pending = await consumePendingQuickAction();
      if (!disposed && pending) {
        triggerAction(pending.action);
      }
    };

    const setup = async () => {
      listenerHandle = await addQuickActionListener((event) => {
        triggerAction(event.action);
      });
      await checkPending();
    };

    void setup();

    const handleResumeCheck = () => {
      if (document.visibilityState === 'visible') {
        void checkPending();
      }
    };

    document.addEventListener('visibilitychange', handleResumeCheck);
    window.addEventListener('focus', handleResumeCheck);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleResumeCheck);
      window.removeEventListener('focus', handleResumeCheck);
      if (listenerHandle) {
        void listenerHandle.remove();
      }
    };
  }, []);

  const latestLangRef = useRef(lang);
  latestLangRef.current = lang;

  useEffect(() => {
    const handleOfflineReady = () => {
      const text = TRANSLATIONS[latestLangRef.current].pwaOfflineReadyToast;
      showToast(text, 5000);
    };
    window.addEventListener(PWA_OFFLINE_READY_EVENT, handleOfflineReady);
    return () => {
      window.removeEventListener(PWA_OFFLINE_READY_EVENT, handleOfflineReady);
    };
  }, []);

  useEffect(() => {
    if (!isNativeScreenCapturePlatform()) return;
    let disposed = false;
    let listenerHandle: { remove: () => Promise<void> } | null = null;

    const deliverDetection = (detection: ScreenCaptureDetection | null) => {
      if (disposed || !detection) return;
      const now = Date.now();
      const check = shouldAcceptDetectedCode(
        detection,
        lastScreenDetectionRef.current.key,
        lastScreenDetectionRef.current.at,
        now
      );
      if (!check.accept) return;

      lastScreenDetectionRef.current = { key: check.key, at: now };
      playScanSuccessSound();
      triggerHaptic([40, 30, 80]);
      setTurnstileModalOpen(false);
      setFolderModalOpen(false);
      setAboutOpen(false);
      const nextFormat = mapNativeCodeFormat(detection.format);
      setScannedRawContent(normalizeScannedPayloadText(detection.data, nextFormat));
      setScannedFormat(nextFormat);
      setScannedEcc(nextFormat === 'QR_CODE' ? mapNativeErrorCorrectionLevel(detection.errorCorrectionLevel) : undefined);
      setScannedSource('screen');
      setSelectedItemForModal(null);
      setCleanModalOpen(true);
    };

    const checkPendingDetection = async () => {
      const pending = await consumePendingScreenDetection();
      if (!disposed && pending) {
        deliverDetection(pending);
      }
    };

    const setup = async () => {
      listenerHandle = await addScreenCodeDetectedListener((event) => {
        deliverDetection(event);
      });
      await checkPendingDetection();
    };

    void setup();

    const handleResumeCheck = () => {
      if (document.visibilityState === 'visible') {
        void checkPendingDetection();
      }
    };

    document.addEventListener('visibilitychange', handleResumeCheck);
    window.addEventListener('focus', handleResumeCheck);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleResumeCheck);
      window.removeEventListener('focus', handleResumeCheck);
      if (listenerHandle) {
        void listenerHandle.remove();
      }
    };
  }, []);

  const dismissToast = () => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setStatusToast(null);
  };

  const showToast = (message: string, durationMs = 3000) => {
    setStatusToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      setStatusToast(null);
    }, durationMs);
  };

  const handleLanguageChange = (nextLang: Language) => {
    setLang(nextLang);
    saveLanguagePreference(nextLang);
  };

  const handleLogoTap = () => {
    playTapSound();
    logoTapCountRef.current += 1;

    if (logoTapTimerRef.current) {
      clearTimeout(logoTapTimerRef.current);
    }

    if (logoTapCountRef.current >= 5) {
      logoTapCountRef.current = 0;
      const nextDemo = !demoMode;
      setDemoMode(nextDemo);
      saveDemoMode(nextDemo);
      triggerHaptic(30);
      const demoIds = SEED_ITEMS.map((item) => item.id);
      setItems((prev) =>
        nextDemo ? mergeDemoItems(prev, SEED_ITEMS) : stripDemoItems(prev, demoIds)
      );
      showToast(nextDemo ? t.demoModeActivated : t.demoModeDeactivated);
      return;
    }

    logoTapTimerRef.current = setTimeout(() => {
      logoTapCountRef.current = 0;
    }, 1800);
  };

  // Handle scanned QR or barcode detection from Camera, Screen capture, or File
  const handleQrDetected = (
    rawText: string,
    source: 'camera' | 'screen' | 'file',
    codeFormat: CodeFormat = 'QR_CODE',
    ecc?: QrErrorCorrectionLevel
  ) => {
    setScannedRawContent(rawText);
    setScannedFormat(codeFormat);
    setScannedEcc(codeFormat === 'QR_CODE' ? normalizeOptionalQrEcc(ecc) : undefined);
    setScannedSource(source);
    setSelectedItemForModal(null);
    setCleanModalOpen(true);
  };

  // Open existing item from gallery in CleanQrModal
  const handleSelectItemFromGallery = (item: StoredQrItem) => {
    setScannedRawContent(item.rawContent);
    setScannedFormat(item.codeFormat || 'QR_CODE');
    setScannedEcc(normalizeOptionalQrEcc(item.style?.ecc));
    setScannedSource(item.source);
    setSelectedItemForModal(item);
    setCleanModalOpen(true);
  };

  // Open turnstile mode directly from gallery card (native mobile only)
  const handleOpenTurnstile = (item: StoredQrItem) => {
    if (!isTurnstileSupportedPlatform()) return;
    setTurnstileTarget(item);
    setTurnstileModalOpen(true);
  };

  // Switch from CleanQrModal to dedicated code editor page
  const handleEditCodeFromModal = (draft: CodeEditorDraft) => {
    setEditReturnTab(activeTab === 'generator' ? editReturnTab : activeTab);
    setCleanModalOpen(false);
    setEditingDraft(draft);
    setEditorSessionKey((prev) => prev + 1);
    setActiveTab('generator');
  };

  const handleGeneratorDirtyChange = useCallback((dirty: boolean) => {
    generatorDirtyRef.current = dirty;
  }, []);

  const handleRegisterGeneratorSave = useCallback((handler: (() => boolean) | null) => {
    generatorSaveRef.current = handler;
  }, []);

  const handleDisableWarnings = useCallback(() => {
    setShowWarnings(false);
    saveShowWarnings(false);
  }, []);

  const requestLeaveGenerator = (action: () => void) => {
    if (
      shouldPromptLeaveWarning({
        activeTab,
        isGeneratorDirty: generatorDirtyRef.current,
        showWarnings,
      })
    ) {
      pendingLeaveActionRef.current = action;
      setDontShowLeaveWarningAgain(false);
      setUnsavedLeaveModalOpen(true);
      return;
    }
    action();
  };

  const handleStayInGenerator = () => {
    playTapSound();
    pendingLeaveActionRef.current = null;
    setDontShowLeaveWarningAgain(false);
    setUnsavedLeaveModalOpen(false);
  };

  const handleSaveAndLeaveGenerator = () => {
    playTapSound();
    const saved = generatorSaveRef.current?.() ?? false;
    if (!saved) {
      setDontShowLeaveWarningAgain(false);
      setUnsavedLeaveModalOpen(false);
      return;
    }
    if (dontShowLeaveWarningAgain) {
      handleDisableWarnings();
    }
    const pending = pendingLeaveActionRef.current;
    pendingLeaveActionRef.current = null;
    generatorDirtyRef.current = false;
    setDontShowLeaveWarningAgain(false);
    setUnsavedLeaveModalOpen(false);
    pending?.();
  };

  const handleConfirmDiscardGenerator = () => {
    playTapSound();
    triggerHaptic(20);
    if (dontShowLeaveWarningAgain) {
      handleDisableWarnings();
    }
    const pending = pendingLeaveActionRef.current;
    pendingLeaveActionRef.current = null;
    generatorDirtyRef.current = false;
    setDontShowLeaveWarningAgain(false);
    setUnsavedLeaveModalOpen(false);
    pending?.();
  };

  const handleCancelEdit = () => {
    requestLeaveGenerator(() => {
      setEditingDraft(null);
      setActiveTab(editReturnTab);
      if (scannedRawContent) {
        setCleanModalOpen(true);
      }
    });
  };

  // Save or update an item in gallery
  const handleSaveToGallery = (
    itemData: Omit<StoredQrItem, 'id' | 'createdAt'>,
    existingId?: string
  ) => {
    if (existingId) {
      setItems((prev) =>
        prev.map((it) => (it.id === existingId ? { ...it, ...itemData } : it))
      );
      if (selectedItemForModal?.id === existingId) {
        setSelectedItemForModal((prev) => (prev ? { ...prev, ...itemData } : prev));
        setScannedRawContent(itemData.rawContent);
        setScannedFormat(itemData.codeFormat || 'QR_CODE');
        setScannedEcc(normalizeOptionalQrEcc(itemData.style?.ecc));
      }
    } else {
      const newItem: StoredQrItem = {
        ...itemData,
        id: `qr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        createdAt: Date.now(),
      };
      setItems((prev) => [newItem, ...prev]);
    }
  };

  const handleToggleFavorite = (id: string) => {
    triggerHaptic(15);
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, isFavorite: !it.isFavorite } : it))
    );
  };

  const handleDeleteItem = (id: string) => {
    triggerHaptic(20);
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleMoveItem = (id: string, targetFolderId: string) => {
    triggerHaptic(15);
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, folderId: targetFolderId } : it))
    );
  };

  const handleSaveFolder = (newFolder: Folder) => {
    setFolders((prev) => {
      const exists = prev.some((f) => f.id === newFolder.id);
      if (exists) {
        return prev.map((f) => (f.id === newFolder.id ? newFolder : f));
      }
      return [...prev, newFolder];
    });
    setEditingFolder(null);
  };

  const handleDeleteFolder = (folderId: string) => {
    if (folders.length <= 1) return;
    triggerHaptic(20);
    const remaining = folders.filter((f) => f.id !== folderId);
    const fallbackId = (remaining.find((f) => f.id === 'docs') || remaining[0]).id;
    setItems((prev) => prev.map((it) => (it.folderId === folderId ? { ...it, folderId: fallbackId } : it)));
    setFolders(remaining);
  };

  const handleReorderFolders = (fromIndex: number, toIndex: number) => {
    setFolders((prev) => reorderFolders(prev, fromIndex, toIndex));
  };

  const activeSectionTitle =
    activeTab === 'scanner'
      ? t.tabScanner
      : activeTab === 'gallery'
        ? t.tabGallery
        : activeTab === 'generator'
          ? editingDraft
            ? t.tabEdit
            : t.tabCreate
          : t.tabSettings;

  const handleSaveCustomTemplate = (savedTpl: CustomQrTemplate) => {
    setCustomTemplates((prev) => {
      const exists = prev.some((tpl) => tpl.id === savedTpl.id);
      if (exists) {
        return prev.map((tpl) => (tpl.id === savedTpl.id ? savedTpl : tpl));
      }
      return [...prev, savedTpl];
    });
    showToast(t.customTplSavedToast);
  };

  const handleDeleteCustomTemplate = (id: string) => {
    setCustomTemplates((prev) => prev.filter((tpl) => tpl.id !== id));
    setPendingCustomTemplateId((prev) => (prev === id ? null : prev));
    showToast(t.customTplDeletedToast);
  };

  const handleReorderCustomTemplates = (fromIndex: number, toIndex: number) => {
    setCustomTemplates((prev) => reorderCustomTemplates(prev, fromIndex, toIndex));
  };

  const handleImportCustomTemplate = (importedTpl: CustomQrTemplate) => {
    setCustomTemplates((prev) => [...prev, importedTpl]);
    setPendingCustomTemplateId(importedTpl.id);
    setEditingDraft(null);
    setEditorSessionKey((prev) => prev + 1);
    setActiveTab('generator');
    showToast(t.customTplImportedToast);
  };

  const handleExportBackup = async () => {
    const dataStr = serializeBackupPayload(items, customTemplates);
    const fileName = `ectode-backup-${new Date().toISOString().slice(0, 10)}.json`;
    try {
      const res = await saveFileToDevice({
        fileName,
        mimeType: 'application/json',
        textContent: dataStr,
      });
      if (res.saved) {
        showToast(`${t.savedToDownloads} ${res.fileName}`);
      }
    } catch {
      showToast(t.downloadFailed);
    }
  };

  const handleImportBackup = (
    importedItems: StoredQrItem[],
    importedTemplates?: CustomQrTemplate[]
  ) => {
    setItems(importedItems);
    if (Array.isArray(importedTemplates)) {
      setCustomTemplates(importedTemplates);
    }
    showToast(`${t.backupRestored} ${importedItems.length}`);
  };

  return (
    <div className="native-camera-root min-h-screen bg-[#121316] text-[#e3e2e6] flex flex-col font-sans select-none overflow-x-hidden">
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 bg-[#121316]/95 backdrop-blur-md px-4 safe-top-header pb-3 border-b border-white/[0.04]">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          {/* Logo & Brand (5 taps toggles hidden Demo Mode) */}
          <button
            type="button"
            onClick={handleLogoTap}
            aria-label="Ectode"
            className="flex items-center gap-3 text-left rounded-2xl focus:outline-none active:scale-95 transition-transform"
          >
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shadow-sm border transition-colors duration-200 ${
                theme === 'dark'
                  ? 'bg-[#244927] text-[#a8f09b] border-[#a8f09b]/15'
                  : 'bg-[#e8f5e9] text-[#2e6c31] border-[#2e6c31]/15'
              }`}
            >
              <QrCode className="w-5 h-5" />
            </div>

            <div>
              <h1 className="font-extrabold text-lg tracking-tight text-[#e3e2e6] leading-tight">
                Ectode
              </h1>
              <p className="text-xs text-[#8e918f] -mt-0.5 font-medium">
                {activeSectionTitle}
              </p>
            </div>
          </button>

          {/* Right Header Action Icons: PWA Install, Settings, Sound, About */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <PWAInstallButton lang={lang} theme={theme} variant="header" />

            {/* Settings Quick Button */}
            <button
              onClick={() => {
                playTapSound();
                requestLeaveGenerator(() => {
                  setEditingDraft(null);
                  setActiveTab('settings');
                });
              }}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-all border ${
                activeTab === 'settings'
                  ? theme === 'dark'
                    ? 'bg-[#a8f09b] text-[#0b3810] shadow-sm border-transparent'
                    : 'bg-[#d8efd4] text-[#113d16] shadow-sm border-[#2e6c31]/20'
                  : 'bg-[#1e1f23] hover:bg-[#282a2f] text-[#c4c7c5] hover:text-[#e3e2e6] border-white/[0.04]'
              }`}
              title={t.tabSettings}
              aria-label={t.tabSettings}
            >
              <SettingsIcon className="w-4 h-4" />
            </button>

            {/* Sound Toggle */}
            <button
              onClick={() => {
                const next = !soundEnabled;
                saveSoundEnabled(next);
                setAudioPreferences({ soundEnabled: next });
                setSoundEnabled(next);
                if (next) {
                  playTapSound();
                } else {
                  triggerHaptic(12);
                }
              }}
              className="w-10 h-10 rounded-full bg-[#1e1f23] hover:bg-[#282a2f] active:scale-95 flex items-center justify-center text-[#c4c7c5] hover:text-[#e3e2e6] transition-all border border-white/[0.04]"
              title={soundEnabled ? t.soundOn : t.soundOff}
              aria-label={soundEnabled ? t.soundOn : t.soundOff}
              aria-pressed={soundEnabled}
            >
              {soundEnabled ? (
                <Volume2 className={`w-4 h-4 ${theme === 'dark' ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
              ) : (
                <VolumeX className="w-4 h-4 text-[#8e918f]" />
              )}
            </button>

            {/* About App */}
            <button
              onClick={() => {
                playTapSound();
                setAboutOpen(true);
              }}
              className="w-10 h-10 rounded-full bg-[#1e1f23] hover:bg-[#282a2f] active:scale-95 flex items-center justify-center text-[#c4c7c5] hover:text-[#e3e2e6] transition-all border border-white/[0.04]"
              title={t.aboutApp}
              aria-label={t.aboutApp}
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <OfflineIndicator lang={lang} theme={theme} />

      {/* Main Screen Content View */}
      <main className="flex-1 pb-32 pt-2">
        {activeTab === 'scanner' && (
          <ScannerView
            onQrDetected={handleQrDetected}
            lang={lang}
            theme={theme}
            demoMode={demoMode}
            suspended={shouldSuspendCamera({
              cleanModalOpen,
              turnstileModalOpen,
              folderModalOpen,
              aboutOpen,
            })}
            quickActionRequest={quickActionRequest}
            onQuickActionHandled={(nonce) => {
              setQuickActionRequest((prev) => (prev && prev.nonce === nonce ? null : prev));
            }}
          />
        )}

        {activeTab === 'gallery' && (
          <GalleryView
            items={items}
            folders={folders}
            lang={lang}
            theme={theme}
            showWarnings={showWarnings}
            onDisableWarnings={handleDisableWarnings}
            onSelectItem={handleSelectItemFromGallery}
            onOpenTurnstile={handleOpenTurnstile}
            onToggleFavorite={handleToggleFavorite}
            onDeleteItem={handleDeleteItem}
            onMoveItem={handleMoveItem}
            onOpenCreateFolder={() => {
              setEditingFolder(null);
              setFolderModalOpen(true);
            }}
            onEditFolder={(folder) => {
              setEditingFolder(folder);
              setFolderModalOpen(true);
            }}
            onDeleteFolder={handleDeleteFolder}
            onReorderFolders={handleReorderFolders}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onNavigateToScan={() => {
              setEditingDraft(null);
              setActiveTab('scanner');
            }}
            onNavigateToCreate={() => {
              setEditingDraft(null);
              setPendingCustomTemplateId(null);
              setEditorSessionKey((prev) => prev + 1);
              setActiveTab('generator');
            }}
          />
        )}

        {activeTab === 'generator' && (
          <GeneratorView
            key={editingDraft ? `edit-${editorSessionKey}` : `create-${editorSessionKey}`}
            folders={folders}
            customTemplates={customTemplates}
            initialCustomTemplateId={editingDraft ? null : pendingCustomTemplateId}
            lang={lang}
            theme={theme}
            defaultDownloadFormat={downloadFormat}
            showWarnings={showWarnings}
            editDraft={editingDraft}
            onCancelEdit={handleCancelEdit}
            onSaveToGallery={handleSaveToGallery}
            onSaveCustomTemplate={handleSaveCustomTemplate}
            onDeleteCustomTemplate={handleDeleteCustomTemplate}
            onReorderCustomTemplates={handleReorderCustomTemplates}
            onDirtyChange={handleGeneratorDirtyChange}
            onRegisterSaveHandler={handleRegisterGeneratorSave}
            onOpenGallery={() => {
              generatorDirtyRef.current = false;
              setEditingDraft(null);
              setPendingCustomTemplateId(null);
              setActiveTab('gallery');
            }}
            onShowToast={showToast}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            lang={lang}
            onLanguageChange={handleLanguageChange}
            theme={theme}
            onThemeChange={(newTheme) => setTheme(newTheme)}
            soundEnabled={soundEnabled}
            onToggleSound={() => {
              const next = !soundEnabled;
              saveSoundEnabled(next);
              setAudioPreferences({ soundEnabled: next });
              setSoundEnabled(next);
            }}
            hapticEnabled={hapticEnabled}
            onToggleHaptic={() => {
              const next = !hapticEnabled;
              saveHapticEnabled(next);
              setAudioPreferences({ hapticEnabled: next });
              setHapticEnabled(next);
            }}
            showGalleryBadge={showGalleryBadge}
            onToggleGalleryBadge={() => {
              setShowGalleryBadge((prev) => {
                const next = !prev;
                saveShowGalleryBadge(next);
                return next;
              });
            }}
            showWarnings={showWarnings}
            onToggleShowWarnings={() => {
              setShowWarnings((prev) => {
                const next = !prev;
                saveShowWarnings(next);
                return next;
              });
            }}
            downloadFormat={downloadFormat}
            onDownloadFormatChange={(format) => {
              setDownloadFormat(format);
              saveDownloadFormat(format);
            }}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onOpenAbout={() => setAboutOpen(true)}
            onShowToast={showToast}
          />
        )}
      </main>

      {/* Bottom Navigation Bar */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 bg-[#1e1f23] border-t border-white/[0.04] px-3 pt-2 safe-bottom-nav shadow-2xl"
        aria-label="Main navigation"
      >
        <div className="max-w-md mx-auto grid grid-cols-4 gap-1">
          {/* Scanner Tab */}
          <button
            onClick={() => {
              playTapSound();
              requestLeaveGenerator(() => {
                setEditingDraft(null);
                setActiveTab('scanner');
              });
            }}
            className="flex flex-col items-center justify-center py-1 group"
            aria-label={t.tabScanner}
          >
            <div
              className={`w-14 sm:w-16 h-8 rounded-full flex items-center justify-center transition-all duration-200 ${
                activeTab === 'scanner'
                  ? theme === 'dark'
                    ? 'bg-[#a8f09b] text-[#0b3810] shadow-sm'
                    : 'bg-[#d8efd4] text-[#113d16] shadow-sm'
                  : theme === 'dark'
                    ? 'text-[#c4c7c5] hover:bg-white/[0.06]'
                    : 'text-[#575a56] hover:bg-black/[0.05]'
              }`}
            >
              <ScanLine className="w-5 h-5" />
            </div>
            <span
              className={`text-[11px] sm:text-xs mt-1 transition-colors ${
                activeTab === 'scanner'
                  ? theme === 'dark' ? 'font-bold text-[#e3e2e6]' : 'font-bold text-[#191c19]'
                  : 'text-[#8e918f]'
              }`}
            >
              {t.tabScanner}
            </span>
          </button>

          {/* Gallery Tab */}
          <button
            onClick={() => {
              playTapSound();
              requestLeaveGenerator(() => {
                setEditingDraft(null);
                setActiveTab('gallery');
              });
            }}
            className="flex flex-col items-center justify-center py-1 group relative"
            aria-label={t.tabGallery}
          >
            <div
              className={`w-14 sm:w-16 h-8 rounded-full flex items-center justify-center transition-all duration-200 relative ${
                activeTab === 'gallery'
                  ? theme === 'dark'
                    ? 'bg-[#a8f09b] text-[#0b3810] shadow-sm'
                    : 'bg-[#d8efd4] text-[#113d16] shadow-sm'
                  : theme === 'dark'
                    ? 'text-[#c4c7c5] hover:bg-white/[0.06]'
                    : 'text-[#575a56] hover:bg-black/[0.05]'
              }`}
            >
              <GalleryIcon className="w-5 h-5" />
              {showGalleryBadge && items.length > 0 && (
                <span className={`absolute -top-1 right-2 sm:right-2.5 min-w-4 h-4 px-1 rounded-full font-extrabold text-[10px] flex items-center justify-center shadow-sm ${
                  theme === 'dark' ? 'bg-[#f2b8b5] text-[#601410]' : 'bg-[#2e6c31] text-white'
                }`}>
                  {items.length > 99 ? '99+' : items.length}
                </span>
              )}
            </div>
            <span
              className={`text-[11px] sm:text-xs mt-1 transition-colors ${
                activeTab === 'gallery'
                  ? theme === 'dark' ? 'font-bold text-[#e3e2e6]' : 'font-bold text-[#191c19]'
                  : 'text-[#8e918f]'
              }`}
            >
              {t.tabGallery}
            </span>
          </button>

          {/* Generator Tab */}
          <button
            onClick={() => {
              playTapSound();
              if (activeTab === 'generator' && !editingDraft) {
                return;
              }
              requestLeaveGenerator(() => {
                setEditingDraft(null);
                setPendingCustomTemplateId(null);
                setEditorSessionKey((prev) => prev + 1);
                setActiveTab('generator');
              });
            }}
            className="flex flex-col items-center justify-center py-1 group"
            aria-label={t.tabCreate}
          >
            <div
              className={`w-14 sm:w-16 h-8 rounded-full flex items-center justify-center transition-all duration-200 ${
                activeTab === 'generator'
                  ? theme === 'dark'
                    ? 'bg-[#a8f09b] text-[#0b3810] shadow-sm'
                    : 'bg-[#d8efd4] text-[#113d16] shadow-sm'
                  : theme === 'dark'
                    ? 'text-[#c4c7c5] hover:bg-white/[0.06]'
                    : 'text-[#575a56] hover:bg-black/[0.05]'
              }`}
            >
              <PlusCircle className="w-5 h-5" />
            </div>
            <span
              className={`text-[11px] sm:text-xs mt-1 transition-colors ${
                activeTab === 'generator'
                  ? theme === 'dark' ? 'font-bold text-[#e3e2e6]' : 'font-bold text-[#191c19]'
                  : 'text-[#8e918f]'
              }`}
            >
              {t.tabCreate}
            </span>
          </button>

          {/* Settings Tab */}
          <button
            onClick={() => {
              playTapSound();
              requestLeaveGenerator(() => {
                setEditingDraft(null);
                setActiveTab('settings');
              });
            }}
            className="flex flex-col items-center justify-center py-1 group"
            aria-label={t.tabSettings}
          >
            <div
              className={`w-14 sm:w-16 h-8 rounded-full flex items-center justify-center transition-all duration-200 ${
                activeTab === 'settings'
                  ? theme === 'dark'
                    ? 'bg-[#a8f09b] text-[#0b3810] shadow-sm'
                    : 'bg-[#d8efd4] text-[#113d16] shadow-sm'
                  : theme === 'dark'
                    ? 'text-[#c4c7c5] hover:bg-white/[0.06]'
                    : 'text-[#575a56] hover:bg-black/[0.05]'
              }`}
            >
              <SettingsIcon className="w-5 h-5" />
            </div>
            <span
              className={`text-[11px] sm:text-xs mt-1 transition-colors ${
                activeTab === 'settings'
                  ? theme === 'dark' ? 'font-bold text-[#e3e2e6]' : 'font-bold text-[#191c19]'
                  : 'text-[#8e918f]'
              }`}
            >
              {t.tabSettings}
            </span>
          </button>
        </div>
      </nav>

      {/* Pristine Clean Reconstruction Modal */}
      {cleanModalOpen && scannedRawContent && (
        <CleanQrModal
          key={`${selectedItemForModal?.id ?? 'scan'}::${scannedFormat}::${scannedEcc ?? 'M'}::${scannedRawContent}`}
          isOpen={cleanModalOpen}
          onClose={() => setCleanModalOpen(false)}
          rawContent={scannedRawContent}
          codeFormat={scannedFormat}
          detectedEcc={scannedEcc}
          existingItem={selectedItemForModal}
          source={scannedSource}
          folders={folders}
          lang={lang}
          theme={theme}
          defaultDownloadFormat={downloadFormat}
          onSaveToGallery={handleSaveToGallery}
          onEditCode={handleEditCodeFromModal}
          onImportTemplate={handleImportCustomTemplate}
          onShowToast={showToast}
        />
      )}

      {/* Turnstile High Brightness Fullscreen Modal */}
      {isTurnstileSupportedPlatform() && turnstileTarget && (
        <TurnstileModal
          isOpen={turnstileModalOpen}
          onClose={() => {
            setTurnstileModalOpen(false);
            setTurnstileTarget(null);
          }}
          title={turnstileTarget.title}
          rawContent={turnstileTarget.rawContent}
          codeFormat={turnstileTarget.codeFormat}
          ecc={turnstileTarget.style?.ecc}
          folderName={folders.find((f) => f.id === turnstileTarget.folderId)?.name}
          lang={lang}
        />
      )}

      {/* Custom Folder Creator & Editor Modal */}
      <FolderModal
        isOpen={folderModalOpen}
        onClose={() => {
          setFolderModalOpen(false);
          setEditingFolder(null);
        }}
        existingFolder={editingFolder}
        lang={lang}
        theme={theme}
        onSave={handleSaveFolder}
      />

      {/* About Modal */}
      {aboutOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
          role="dialog"
          aria-label={t.aboutApp}
        >
          <div className={`${theme === 'dark' ? 'bg-[#1e1f23] text-[#e3e2e6] border-white/[0.06]' : 'bg-white text-[#191c19] border-black/[0.08]'} w-full max-w-sm rounded-[28px] p-6 shadow-2xl space-y-4 border`}>
            <div className={`flex items-center justify-between border-b pb-3 ${theme === 'dark' ? 'border-white/[0.06]' : 'border-black/[0.06]'}`}>
              <div className="flex items-center gap-2.5">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${theme === 'dark' ? 'bg-[#244927] text-[#a8f09b]' : 'bg-[#e8f5e9] text-[#2e6c31]'}`}>
                  <QrCode className="w-4 h-4" />
                </div>
                <div className="flex items-center gap-2">
                  <h3 className={`font-bold text-lg ${theme === 'dark' ? 'text-[#e3e2e6]' : 'text-[#191c19]'}`}>
                    {t.aboutTitle}
                  </h3>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                    theme === 'dark' ? 'bg-[#244927] text-[#a8f09b]' : 'bg-[#e8f5e9] text-[#2e6c31]'
                  }`}>
                    v1.7.2
                  </span>
                </div>
              </div>
              <button
                onClick={() => setAboutOpen(false)}
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                  theme === 'dark' ? 'bg-white/[0.04] hover:bg-white/[0.1] text-[#c4c7c5] hover:text-white' : 'bg-black/[0.04] hover:bg-black/[0.08] text-[#575a56] hover:text-[#191c19]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={`space-y-3 text-xs leading-relaxed ${theme === 'dark' ? 'text-[#c4c7c5]' : 'text-[#404943]'}`}>
              <div className={`flex items-start gap-3 p-2.5 rounded-2xl ${theme === 'dark' ? 'bg-[#282a2f]' : 'bg-[#eef1ec]'}`}>
                <Smartphone className={`w-4 h-4 shrink-0 mt-0.5 ${theme === 'dark' ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
                <span>
                  <strong className={theme === 'dark' ? 'text-[#e3e2e6]' : 'text-[#191c19]'}>{t.feature1Title}:</strong> {t.feature1Desc}
                </span>
              </div>
              <div className={`flex items-start gap-3 p-2.5 rounded-2xl ${theme === 'dark' ? 'bg-[#282a2f]' : 'bg-[#eef1ec]'}`}>
                <Sparkles className={`w-4 h-4 shrink-0 mt-0.5 ${theme === 'dark' ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
                <span>
                  <strong className={theme === 'dark' ? 'text-[#e3e2e6]' : 'text-[#191c19]'}>{t.feature2Title}:</strong> {t.feature2Desc}
                </span>
              </div>
              <div className={`flex items-start gap-3 p-2.5 rounded-2xl ${theme === 'dark' ? 'bg-[#282a2f]' : 'bg-[#eef1ec]'}`}>
                <GalleryIcon className={`w-4 h-4 shrink-0 mt-0.5 ${theme === 'dark' ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
                <span>
                  <strong className={theme === 'dark' ? 'text-[#e3e2e6]' : 'text-[#191c19]'}>{t.feature3Title}:</strong> {t.feature3Desc}
                </span>
              </div>
              <a
                href="https://github.com/RaspingMango/Ectode"
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (!isNativeLinkPlatform()) return;
                  e.preventDefault();
                  playTapSound();
                  void openExternalUrl('https://github.com/RaspingMango/Ectode', {
                    mode: 'app',
                    chooserTitle: t.githubRepoTitle,
                  });
                }}
                className={`flex items-center justify-between gap-3 p-3 rounded-2xl transition-colors border ${
                  theme === 'dark'
                    ? 'bg-[#282a2f] hover:bg-[#33353a] border-white/[0.06] text-[#e3e2e6]'
                    : 'bg-[#eef1ec] hover:bg-[#e2e6df] border-black/[0.06] text-[#191c19]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Github className={`w-4 h-4 shrink-0 ${theme === 'dark' ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
                  <div className="min-w-0">
                    <div className="font-bold text-xs leading-tight">{t.githubRepoTitle}</div>
                    <div className={`text-[11px] truncate ${theme === 'dark' ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`}>
                      github.com/RaspingMango/Ectode
                    </div>
                  </div>
                </div>
                <ExternalLink className={`w-3.5 h-3.5 shrink-0 ${theme === 'dark' ? 'text-[#8e918f]' : 'text-[#575a56]'}`} />
              </a>
            </div>

            <button
              onClick={() => setAboutOpen(false)}
              className={`w-full py-3 rounded-full font-bold text-xs active:scale-98 transition-all shadow-md ${
                theme === 'dark'
                  ? 'bg-[#a8f09b] text-[#0b3810] hover:brightness-105'
                  : 'bg-[#2e6c31] text-white hover:bg-[#255928]'
              }`}
            >
              {t.aboutUnderstood}
            </button>
          </div>
        </div>
      )}
      {/* Unsaved Code / Changes Leave Confirmation Modal */}
      {unsavedLeaveModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsaved-leave-title"
          data-testid="unsaved-leave-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleStayInGenerator();
            }
          }}
        >
          <div
            className={`w-full max-w-sm rounded-[28px] p-6 shadow-2xl space-y-4 border ${
              theme === 'dark'
                ? 'bg-[#1e1f23] text-[#e3e2e6] border-white/[0.06]'
                : 'bg-white text-[#191c19] border-black/[0.08]'
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                  theme === 'dark'
                    ? 'bg-[#371e1d] text-[#ffb4ab]'
                    : 'bg-[#fde8e8] text-[#b3261e]'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <h3
                  id="unsaved-leave-title"
                  className={`font-bold text-base leading-snug ${
                    theme === 'dark' ? 'text-[#e3e2e6]' : 'text-[#191c19]'
                  }`}
                >
                  {editingDraft ? t.unsavedChangesTitle : t.unsavedCodeTitle}
                </h3>
                <p
                  className={`text-xs leading-relaxed ${
                    theme === 'dark' ? 'text-[#c4c7c5]' : 'text-[#404943]'
                  }`}
                >
                  {editingDraft ? t.unsavedChangesDesc : t.unsavedCodeDesc}
                </p>
              </div>

              <button
                type="button"
                onClick={handleStayInGenerator}
                aria-label={t.cancelBtn}
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  theme === 'dark'
                    ? 'bg-white/[0.04] hover:bg-white/[0.1] text-[#c4c7c5] hover:text-white'
                    : 'bg-black/[0.04] hover:bg-black/[0.08] text-[#575a56] hover:text-[#191c19]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label
              className={`flex items-center gap-2.5 cursor-pointer select-none pt-1 text-xs font-medium ${
                theme === 'dark' ? 'text-[#c4c7c5]' : 'text-[#404943]'
              }`}
            >
              <input
                type="checkbox"
                data-testid="unsaved-dont-show-again"
                checked={dontShowLeaveWarningAgain}
                onChange={(e) => setDontShowLeaveWarningAgain(e.target.checked)}
                className={`w-4 h-4 rounded cursor-pointer shrink-0 ${
                  theme === 'dark' ? 'accent-[#a8f09b]' : 'accent-[#2e6c31]'
                }`}
              />
              <span>{t.dontShowAgainLabel}</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                data-testid="unsaved-leave-save"
                onClick={handleSaveAndLeaveGenerator}
                className={`w-full py-2.5 px-3 rounded-full font-bold text-xs transition-all active:scale-95 shadow-sm ${
                  theme === 'dark'
                    ? 'bg-[#a8f09b] hover:brightness-105 text-[#0b3810]'
                    : 'bg-[#2e6c31] hover:bg-[#255928] text-white'
                }`}
              >
                {t.unsavedLeaveSaveBtn}
              </button>
              <button
                type="button"
                data-testid="unsaved-leave-discard"
                onClick={handleConfirmDiscardGenerator}
                className={`w-full py-2.5 px-3 rounded-full font-bold text-xs transition-all active:scale-95 shadow-sm ${
                  theme === 'dark'
                    ? 'bg-[#ffb4ab] hover:brightness-105 text-[#690005]'
                    : 'bg-[#b3261e] hover:bg-[#991b1b] text-white'
                }`}
              >
                {t.unsavedLeaveDiscardBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Non-blocking status toast */}
      {statusToast && (
        <button
          type="button"
          data-testid="status-toast"
          onClick={() => {
            playTapSound();
            dismissToast();
          }}
          aria-label={statusToast}
          className={`fixed bottom-24 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)] flex items-center gap-2.5 pl-4 pr-2.5 py-2 rounded-2xl text-xs font-bold text-left shadow-xl border animate-in fade-in cursor-pointer transition-all hover:brightness-105 active:scale-95 ${
            theme === 'dark'
              ? 'bg-[#244927] text-[#c4fbb8] border-[#a8f09b]/30'
              : 'bg-[#2e6c31] text-white border-[#1b4d1e]'
          }`}
        >
          <span className="leading-snug">{statusToast}</span>
          <span
            aria-hidden="true"
            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              theme === 'dark'
                ? 'bg-[#a8f09b]/15 text-[#c4fbb8]'
                : 'bg-white/20 text-white'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </span>
        </button>
      )}
    </div>
  );
}
