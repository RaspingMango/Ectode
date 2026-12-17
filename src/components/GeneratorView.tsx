import {
  CSSProperties,
  PointerEvent as ReactPointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Type,
  Globe,
  Wifi,
  Ticket,
  CreditCard,
  User,
  Phone,
  Mail,
  BookmarkPlus,
  Copy,
  Maximize2,
  Check,
  CheckCircle2,
  Sparkles,
  Barcode,
  AlertCircle,
  Wand2,
  ArrowLeft,
  Pencil,
  SlidersHorizontal,
  ChevronDown,
  RotateCcw,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  BARCODE_FORMATS,
  BarcodeValidationResult,
  CodeFormat,
  DownloadImageFormat,
  Folder,
  StoredQrItem,
  QrDataType,
  buildWifiQrString,
  buildVCardQrString,
  getBarcodeFormatLabel,
  getSampleBarcodeValue,
  is1DBarcodeFormat,
  is2DBwippFormat,
  isSquareCodeFormat,
  suggestFolderForType,
  supportsBarcodeValueText,
  validateBarcodePayload,
} from '../utils/qrLogic';
import {
  CodeEditorDraft,
  GeneratorTemplate,
  QR_FORMAT_TEMPLATES,
  QrFormatTemplate,
  computeGeneratorDirtyState,
  getOrderedCodeStandards,
} from '../utils/codeEditor';
import { generateQrDataUrl, downloadQr, copyQrToClipboard } from '../utils/qrRenderer';
import { TurnstileModal } from './TurnstileModal';
import { playTapSound, triggerHaptic } from '../utils/audio';
import { isTurnstileSupportedPlatform } from '../utils/brightness';
import { Language, TRANSLATIONS, getLocalizedFolderName } from '../utils/i18n';
import { ThemeMode } from '../utils/theme';
import { FolderSelect } from './FolderSelect';
import { CodeColorPicker } from './CodeColorPicker';
import { DownloadButton } from './DownloadButton';
import { WifiAuthSelect } from './WifiAuthSelect';
import { ColorHexInput, CompactToggle, QrStyleCustomizer } from './QrStyleCustomizer';
import {
  DEFAULT_GRADIENT_COLOR,
  QrBorderStyle,
  QrCenterStyle,
  QrCustomStyle,
  QrShapeStyle,
  hasAdvancedQrCustomization,
} from '../utils/qrStyle';
import { useMouseHorizontalScroll } from '../hooks/useMouseHorizontalScroll';
import {
  PREVIEW_PANEL_MAX_HEIGHT,
  PREVIEW_PANEL_MIN_HEIGHT,
  computeResizedPreviewHeight,
  loadPreviewPanelHeight,
  savePreviewPanelHeight,
} from '../utils/storage';

interface GeneratorViewProps {
  folders: Folder[];
  lang?: Language;
  theme?: ThemeMode;
  defaultDownloadFormat?: DownloadImageFormat;
  editDraft?: CodeEditorDraft | null;
  onCancelEdit?: () => void;
  onSaveToGallery: (item: Omit<StoredQrItem, 'id' | 'createdAt'>, existingId?: string) => void;
  onOpenGallery: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onRegisterSaveHandler?: (handler: (() => boolean) | null) => void;
  onShowToast?: (message: string) => void;
}

export function GeneratorView({
  folders,
  lang = 'ru',
  theme = 'dark',
  defaultDownloadFormat = 'png',
  editDraft = null,
  onCancelEdit,
  onSaveToGallery,
  onOpenGallery,
  onDirtyChange,
  onRegisterSaveHandler,
  onShowToast,
}: GeneratorViewProps) {
  const isDark = theme === 'dark';
  const t = TRANSLATIONS[lang];
  const isEditMode = Boolean(editDraft);

  const [template, setTemplate] = useState<GeneratorTemplate>(editDraft?.template ?? 'text');
  const [lastQrTemplate, setLastQrTemplate] = useState<QrFormatTemplate>(
    editDraft && editDraft.template !== 'barcode' ? editDraft.template : 'text'
  );

  // Form Fields
  const [textContent, setTextContent] = useState(editDraft?.textContent ?? '');
  const [urlContent, setUrlContent] = useState(editDraft?.urlContent ?? 'https://');

  // Wi-Fi fields
  const [wifiSsid, setWifiSsid] = useState(editDraft?.wifiSsid ?? '');
  const [wifiPass, setWifiPass] = useState(editDraft?.wifiPass ?? '');
  const [wifiAuth, setWifiAuth] = useState<'WPA' | 'WEP' | 'nopass'>(editDraft?.wifiAuth ?? 'WPA');
  const [wifiHidden, setWifiHidden] = useState(editDraft?.wifiHidden ?? false);

  // Ticket fields
  const [ticketEvent, setTicketEvent] = useState(editDraft?.ticketEvent ?? '');
  const [ticketSeat, setTicketSeat] = useState(editDraft?.ticketSeat ?? '');
  const [ticketCode, setTicketCode] = useState(editDraft?.ticketCode ?? '');

  // Loyalty card fields
  const [loyaltyStore, setLoyaltyStore] = useState(editDraft?.loyaltyStore ?? '');
  const [loyaltyNumber, setLoyaltyNumber] = useState(editDraft?.loyaltyNumber ?? '');

  // Barcode fields
  const [barcodeFormat, setBarcodeFormat] = useState<CodeFormat>(editDraft?.barcodeFormat ?? 'CODE_128');
  const [barcodeValue, setBarcodeValue] = useState<string>(
    () => editDraft?.barcodeValue ?? getSampleBarcodeValue('CODE_128')
  );

  // vCard fields
  const [vcardName, setVcardName] = useState(editDraft?.vcardName ?? '');
  const [vcardPhone, setVcardPhone] = useState(editDraft?.vcardPhone ?? '');
  const [vcardEmail, setVcardEmail] = useState(editDraft?.vcardEmail ?? '');
  const [vcardOrg, setVcardOrg] = useState(editDraft?.vcardOrg ?? '');

  // Phone & Email fields
  const [phoneNumber, setPhoneNumber] = useState(editDraft?.phoneNumber ?? '');
  const [emailAddress, setEmailAddress] = useState(editDraft?.emailAddress ?? '');

  // Metadata & Customization
  const [customTitle, setCustomTitle] = useState(editDraft?.title ?? '');
  const [titleManuallyEdited, setTitleManuallyEdited] = useState(Boolean(editDraft?.title));
  const [selectedFolderId, setSelectedFolderId] = useState(editDraft?.folderId ?? 'docs');
  const [folderManuallyEdited, setFolderManuallyEdited] = useState(Boolean(editDraft?.folderId));
  const [notes, setNotes] = useState(editDraft?.notes ?? '');
  const [fgColor, setFgColor] = useState(editDraft?.fgColor ?? '#000000');
  const [bgColor, setBgColor] = useState(editDraft?.bgColor ?? '#ffffff');
  const [ecc, setEcc] = useState<'L' | 'M' | 'Q' | 'H'>(editDraft?.ecc ?? 'M');
  const [shapeStyle, setShapeStyle] = useState<QrShapeStyle>(editDraft?.shapeStyle ?? 'square');
  const [transparentBg, setTransparentBg] = useState(Boolean(editDraft?.transparentBg));
  const [useGradient, setUseGradient] = useState(Boolean(editDraft?.useGradient));
  const [gradientColor, setGradientColor] = useState(editDraft?.gradientColor ?? DEFAULT_GRADIENT_COLOR);
  const [hideBarcodeText, setHideBarcodeText] = useState(Boolean(editDraft?.hideBarcodeText));
  const [borderStyle, setBorderStyle] = useState<QrBorderStyle>(editDraft?.borderStyle ?? 'square');
  const [borderColor, setBorderColor] = useState<string | undefined>(editDraft?.borderColor);
  const [centerStyle, setCenterStyle] = useState<QrCenterStyle>(editDraft?.centerStyle ?? 'square');
  const [centerColor, setCenterColor] = useState<string | undefined>(editDraft?.centerColor);
  const [showAdvancedStyle, setShowAdvancedStyle] = useState(false);
  const [barcodeGradientPaletteOpen, setBarcodeGradientPaletteOpen] = useState(false);

  // Status & Previews
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [showTurnstile, setShowTurnstile] = useState(false);
  const showTurnstileMode = isTurnstileSupportedPlatform();
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [copiedImage, setCopiedImage] = useState(false);
  const [isDownloaded, setIsDownloaded] = useState(false);
  const templateStripScroll = useMouseHorizontalScroll<HTMLDivElement>();
  const [customPreviewHeight, setCustomPreviewHeight] = useState<number | null>(() =>
    loadPreviewPanelHeight()
  );
  const [isResizingPreview, setIsResizingPreview] = useState(false);
  const previewCardRef = useRef<HTMLDivElement>(null);
  const resizeDragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      resizeDragCleanupRef.current?.();
    };
  }, []);

  const handlePreviewResizePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !previewCardRef.current) return;
    e.preventDefault();

    resizeDragCleanupRef.current?.();

    const startY = e.clientY;
    const startHeight = previewCardRef.current.getBoundingClientRect().height;
    let latestHeight = computeResizedPreviewHeight({
      startHeight,
      deltaY: 0,
      minHeight: PREVIEW_PANEL_MIN_HEIGHT,
      maxHeight: PREVIEW_PANEL_MAX_HEIGHT,
    });
    let hasMoved = false;

    const prevUserSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'ns-resize';
    setIsResizingPreview(true);

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const deltaY = moveEvent.clientY - startY;
      if (!hasMoved && Math.abs(deltaY) < 2) return;
      hasMoved = true;
      latestHeight = computeResizedPreviewHeight({
        startHeight,
        deltaY,
        minHeight: PREVIEW_PANEL_MIN_HEIGHT,
        maxHeight: PREVIEW_PANEL_MAX_HEIGHT,
      });
      setCustomPreviewHeight(latestHeight);
    };

    const cleanupListeners = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
      document.body.style.userSelect = prevUserSelect;
      document.body.style.cursor = prevCursor;
      setIsResizingPreview(false);
      resizeDragCleanupRef.current = null;
    };

    const finishDrag = () => {
      cleanupListeners();
      if (hasMoved) {
        savePreviewPanelHeight(latestHeight);
      }
    };

    resizeDragCleanupRef.current = cleanupListeners;
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
  };

  const activeCodeFormat: CodeFormat = template === 'barcode' ? barcodeFormat : 'QR_CODE';
  const isBarcodeMode = is1DBarcodeFormat(activeCodeFormat);
  const isWidePreview = !isSquareCodeFormat(activeCodeFormat);
  const hasBarcodeTextOption = supportsBarcodeValueText(activeCodeFormat);

  const barcodeValidation = useMemo<BarcodeValidationResult>(() => {
    if (!isBarcodeMode) {
      return { valid: true, normalizedValue: '' };
    }
    return validateBarcodePayload(barcodeValue, barcodeFormat);
  }, [isBarcodeMode, barcodeValue, barcodeFormat]);

  const barcodeErrorText = useMemo(() => {
    if (!isBarcodeMode || barcodeValidation.valid) return null;
    switch (barcodeValidation.errorKey) {
      case 'empty': return t.barcodeErrEmpty;
      case 'ean13Digits': return t.barcodeErrEan13Digits;
      case 'ean13CheckDigit': return t.barcodeErrEan13Check;
      case 'ean8Digits': return t.barcodeErrEan8Digits;
      case 'ean8CheckDigit': return t.barcodeErrEan8Check;
      case 'upcaDigits': return t.barcodeErrUpcaDigits;
      case 'upcaCheckDigit': return t.barcodeErrUpcaCheck;
      case 'upceDigits': return t.barcodeErrUpceDigits;
      case 'code39Chars': return t.barcodeErrCode39;
      case 'code93Ascii': return t.barcodeErrCode93;
      case 'itfDigits': return t.barcodeErrItf;
      case 'codabarChars': return t.barcodeErrCodabar;
      case 'pdf417Length': return t.barcodeErrPdf417Length;
      case 'dataMatrixLength': return t.barcodeErrDataMatrixLength;
      case 'aztecLength': return t.barcodeErrAztecLength;
      case 'code128Ascii':
      default:
        return t.barcodeErrCode128;
    }
  }, [isBarcodeMode, barcodeValidation, t]);

  // Compute Raw String based on template
  const rawQrString = useMemo(() => {
    switch (template) {
      case 'text':
        return textContent.trim() || t.genDefaultTextHello;
      case 'url':
        return urlContent.trim() || 'https://google.com';
      case 'wifi':
        return buildWifiQrString(
          wifiSsid.trim() || 'MyNetwork',
          wifiPass.trim(),
          wifiAuth,
          wifiHidden
        );
      case 'ticket':
        return `TICKET:${ticketEvent || 'EVENT'}:${ticketSeat || 'GENERAL'}:${ticketCode || Date.now()}`;
      case 'loyalty':
        return `LOYALTY:${loyaltyStore || 'STORE'}:${loyaltyNumber || '123456789'}`;
      case 'barcode':
        return barcodeValidation.normalizedValue || barcodeValue.trim();
      case 'vcard':
        return buildVCardQrString(
          vcardName.trim() || t.genDefaultVcardName,
          vcardPhone.trim(),
          vcardEmail.trim(),
          vcardOrg.trim()
        );
      case 'phone':
        return `tel:${phoneNumber.replace(/\s+/g, '')}`;
      case 'email':
        return `mailto:${emailAddress.trim()}`;
      default:
        return textContent.trim() || 'Ectode QR';
    }
  }, [
    template,
    textContent,
    urlContent,
    wifiSsid,
    wifiPass,
    wifiAuth,
    wifiHidden,
    ticketEvent,
    ticketSeat,
    ticketCode,
    loyaltyStore,
    loyaltyNumber,
    barcodeValidation.normalizedValue,
    barcodeValue,
    vcardName,
    vcardPhone,
    vcardEmail,
    vcardOrg,
    phoneNumber,
    emailAddress,
    t.genDefaultTextHello,
    t.genDefaultVcardName,
  ]);

  // Determine auto title & suggested folder
  useEffect(() => {
    let type: QrDataType = 'text';
    let defaultTitle = '';

    if (template === 'text') {
      type = 'text';
      defaultTitle = textContent.slice(0, 24) || t.genAutoTitleText;
    } else if (template === 'url') {
      type = 'url';
      defaultTitle = urlContent.replace(/^https?:\/\//, '').split('/')[0] || t.genAutoTitleUrl;
    } else if (template === 'wifi') {
      type = 'wifi';
      defaultTitle = wifiSsid ? `Wi-Fi: ${wifiSsid}` : t.genAutoTitleWifi;
    } else if (template === 'ticket') {
      type = 'ticket';
      defaultTitle = ticketEvent ? `${t.genAutoTitleTicketPrefix}: ${ticketEvent}` : t.genAutoTitleTicketEmpty;
    } else if (template === 'loyalty') {
      type = 'loyalty';
      defaultTitle = loyaltyStore ? `${t.genAutoTitleLoyaltyPrefix}: ${loyaltyStore}` : t.genAutoTitleLoyaltyEmpty;
    } else if (template === 'barcode') {
      type = 'barcode';
      const fmtLabel = getBarcodeFormatLabel(barcodeFormat);
      const val = barcodeValidation.normalizedValue || barcodeValue.trim();
      defaultTitle = val ? `${fmtLabel}: ${val}` : fmtLabel;
    } else if (template === 'vcard') {
      type = 'vcard';
      defaultTitle = vcardName || t.genAutoTitleVcard;
    } else if (template === 'phone') {
      type = 'phone';
      defaultTitle = phoneNumber ? `Tel: ${phoneNumber}` : t.genAutoTitlePhone;
    } else if (template === 'email') {
      type = 'email';
      defaultTitle = emailAddress ? `Email: ${emailAddress}` : 'Email';
    }

    if (!folderManuallyEdited) {
      setSelectedFolderId(suggestFolderForType(type));
    }
    if (!titleManuallyEdited) {
      setCustomTitle(defaultTitle);
    }
  }, [
    template,
    wifiSsid,
    ticketEvent,
    loyaltyStore,
    barcodeFormat,
    barcodeValidation.normalizedValue,
    barcodeValue,
    vcardName,
    phoneNumber,
    emailAddress,
    urlContent,
    textContent,
    titleManuallyEdited,
    folderManuallyEdited,
    t.genAutoTitleLoyaltyEmpty,
    t.genAutoTitleLoyaltyPrefix,
    t.genAutoTitlePhone,
    t.genAutoTitleText,
    t.genAutoTitleTicketEmpty,
    t.genAutoTitleTicketPrefix,
    t.genAutoTitleUrl,
    t.genAutoTitleVcard,
    t.genAutoTitleWifi,
  ]);

  const activeQrStyle: QrCustomStyle = useMemo(
    () => ({
      fgColor,
      bgColor,
      ecc,
      transparentBg,
      useGradient,
      gradientColor,
      ...(isBarcodeMode
        ? {
            hideBarcodeText: hasBarcodeTextOption ? hideBarcodeText : false,
          }
        : {
            shapeStyle,
            borderStyle,
            borderColor,
            centerStyle,
            centerColor,
          }),
    }),
    [
      fgColor,
      bgColor,
      ecc,
      isBarcodeMode,
      hasBarcodeTextOption,
      hideBarcodeText,
      shapeStyle,
      transparentBg,
      useGradient,
      gradientColor,
      borderStyle,
      borderColor,
      centerStyle,
      centerColor,
    ]
  );

  const hasCustomQrStyle = useMemo(
    () =>
      isBarcodeMode
        ? transparentBg || useGradient || (hasBarcodeTextOption && hideBarcodeText)
        : hasAdvancedQrCustomization(activeQrStyle),
    [isBarcodeMode, hasBarcodeTextOption, transparentBg, useGradient, hideBarcodeText, activeQrStyle]
  );

  useEffect(() => {
    if (isBarcodeMode && !barcodeValidation.valid) {
      setPreviewDataUrl('');
      return;
    }

    generateQrDataUrl(rawQrString, {
      ...activeQrStyle,
      margin: 2,
      width: 500,
      codeFormat: activeCodeFormat,
    })
      .then(setPreviewDataUrl)
      .catch(() => setPreviewDataUrl(''));
  }, [rawQrString, activeQrStyle, activeCodeFormat, isBarcodeMode, barcodeValidation.valid]);

  const handleSelectBarcodeFormat = (fmt: CodeFormat) => {
    playTapSound();
    const isCurrentSample = BARCODE_FORMATS.some((other) => getSampleBarcodeValue(other) === barcodeValue.trim());
    setBarcodeFormat(fmt);
    if (!barcodeValue.trim() || isCurrentSample || !validateBarcodePayload(barcodeValue, fmt).valid) {
      setBarcodeValue(getSampleBarcodeValue(fmt));
    }
  };

  const canGenerate = !isBarcodeMode || barcodeValidation.valid;

  const hasUnsavedChanges = useMemo(
    () =>
      computeGeneratorDirtyState({
        current: {
          template,
          textContent,
          urlContent,
          wifiSsid,
          wifiPass,
          wifiAuth,
          wifiHidden,
          ticketEvent,
          ticketSeat,
          ticketCode,
          loyaltyStore,
          loyaltyNumber,
          barcodeFormat,
          barcodeValue,
          vcardName,
          vcardPhone,
          vcardEmail,
          vcardOrg,
          phoneNumber,
          emailAddress,
          title: customTitle,
          titleManuallyEdited,
          folderId: selectedFolderId,
          folderManuallyEdited,
          notes,
          fgColor,
          bgColor,
          ecc,
          shapeStyle,
          transparentBg,
          useGradient,
          gradientColor,
          hideBarcodeText,
          borderStyle,
          borderColor,
          centerStyle,
          centerColor,
        },
        editDraft,
        defaultBarcodeSample: getSampleBarcodeValue('CODE_128'),
        savedSuccess,
      }),
    [
      template,
      textContent,
      urlContent,
      wifiSsid,
      wifiPass,
      wifiAuth,
      wifiHidden,
      ticketEvent,
      ticketSeat,
      ticketCode,
      loyaltyStore,
      loyaltyNumber,
      barcodeFormat,
      barcodeValue,
      vcardName,
      vcardPhone,
      vcardEmail,
      vcardOrg,
      phoneNumber,
      emailAddress,
      customTitle,
      titleManuallyEdited,
      selectedFolderId,
      folderManuallyEdited,
      notes,
      fgColor,
      bgColor,
      ecc,
      shapeStyle,
      transparentBg,
      useGradient,
      gradientColor,
      hideBarcodeText,
      borderStyle,
      borderColor,
      centerStyle,
      centerColor,
      editDraft,
      savedSuccess,
    ]
  );

  useEffect(() => {
    onDirtyChange?.(hasUnsavedChanges);
  }, [hasUnsavedChanges, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  const persistCurrentCode = (): boolean => {
    if (!canGenerate) {
      if (barcodeErrorText) {
        onShowToast?.(barcodeErrorText);
      }
      return false;
    }

    let dataType: QrDataType = 'text';
    if (template === 'url') dataType = 'url';
    if (template === 'wifi') dataType = 'wifi';
    if (template === 'ticket') dataType = 'ticket';
    if (template === 'loyalty') dataType = 'loyalty';
    if (template === 'barcode') {
      const isRetail =
        barcodeFormat === 'EAN_13' ||
        barcodeFormat === 'EAN_8' ||
        barcodeFormat === 'UPC_A' ||
        barcodeFormat === 'UPC_E';
      dataType = isRetail ? 'loyalty' : 'barcode';
    }
    if (template === 'vcard') dataType = 'vcard';
    if (template === 'phone') dataType = 'phone';
    if (template === 'email') dataType = 'email';

    onSaveToGallery(
      {
        title: customTitle.trim() || 'Ectode',
        rawContent: rawQrString,
        folderId: selectedFolderId,
        dataType,
        codeFormat: activeCodeFormat,
        notes: notes.trim(),
        isFavorite: editDraft?.isFavorite ?? false,
        source: editDraft?.source ?? 'generated',
        style: activeQrStyle,
      },
      editDraft?.existingId
    );

    onDirtyChange?.(false);
    return true;
  };

  const triggerSaveConfetti = () => {
    try {
      confetti({
        particleCount: 50,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#a8f09b', '#78dc77', '#ffdcc2'],
      });
    } catch {}
  };

  const saveFromLeaveModalRef = useRef<() => boolean>(() => false);
  saveFromLeaveModalRef.current = () => {
    const saved = persistCurrentCode();
    if (!saved) return false;
    triggerHaptic([30, 20, 50]);
    triggerSaveConfetti();
    onShowToast?.(editDraft?.existingId ? t.changesSavedToast : t.savedToGalleryGen);
    return true;
  };

  useEffect(() => {
    if (!onRegisterSaveHandler) return;
    onRegisterSaveHandler(() => saveFromLeaveModalRef.current());
    return () => {
      onRegisterSaveHandler(null);
    };
  }, [onRegisterSaveHandler]);

  const handleSave = () => {
    if (!persistCurrentCode()) return;
    playTapSound();
    triggerHaptic([30, 20, 50]);
    triggerSaveConfetti();

    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onOpenGallery();
    }, 900);
  };

  const handleDownload = async (format: DownloadImageFormat) => {
    if (!canGenerate) return;
    playTapSound();
    try {
      const res = await downloadQr(rawQrString, customTitle || 'ectode', format, {
        ...activeQrStyle,
        codeFormat: activeCodeFormat,
      });
      if (res.saved) {
        setIsDownloaded(true);
        setTimeout(() => setIsDownloaded(false), 2000);
        onShowToast?.(`${t.savedToDownloads} ${res.fileName}`);
      }
    } catch {
      onShowToast?.(t.downloadFailed);
    }
  };

  const handleCopyImage = async () => {
    if (!canGenerate) return;
    playTapSound();
    const success = await copyQrToClipboard(rawQrString, {
      ...activeQrStyle,
      codeFormat: activeCodeFormat,
    });
    if (success) {
      setCopiedImage(true);
      setTimeout(() => setCopiedImage(false), 2000);
    }
  };

  const codeStandardsList = getOrderedCodeStandards().map((std) => ({
    id: std,
    label: std === 'QR_CODE' ? t.codeKindQr : getBarcodeFormatLabel(std),
  }));

  const qrFormatConfig: Record<QrFormatTemplate, { label: string; icon: typeof Type }> = {
    text: { label: t.templateText, icon: Type },
    url: { label: t.templateUrl, icon: Globe },
    wifi: { label: t.templateWifi, icon: Wifi },
    ticket: { label: t.templateTicket, icon: Ticket },
    loyalty: { label: t.templateLoyalty, icon: CreditCard },
    vcard: { label: t.templateContact, icon: User },
    phone: { label: t.templatePhone, icon: Phone },
    email: { label: t.templateEmail, icon: Mail },
  };

  const qrFormatsList = QR_FORMAT_TEMPLATES.map((id) => ({
    id,
    label: qrFormatConfig[id].label,
    icon: qrFormatConfig[id].icon,
  }));

  return (
    <div className="flex flex-col h-full w-full max-w-4xl mx-auto px-4 py-2 space-y-4">
      {/* Edit Mode Header Bar */}
      {isEditMode && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-[24px] border ${
            isDark
              ? 'bg-[#1e1f23] border-[#a8f09b]/20 text-[#e3e2e6]'
              : 'bg-white border-[#2e6c31]/20 text-[#191c19]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                isDark ? 'bg-[#244927] text-[#a8f09b]' : 'bg-[#e8f5e9] text-[#2e6c31]'
              }`}
            >
              <Pencil className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold leading-tight truncate">{t.editModeBannerTitle}</div>
              <div className="text-[11px] text-[#8e918f] truncate">{t.editModeBannerDesc}</div>
            </div>
          </div>

          {onCancelEdit && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onCancelEdit();
              }}
              className={`shrink-0 px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors active:scale-95 ${
                isDark
                  ? 'bg-[#282a2f] hover:bg-[#33353a] text-[#e3e2e6]'
                  : 'bg-[#eef1ec] hover:bg-[#e2e6df] text-[#191c19]'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t.cancelEditBtn}</span>
            </button>
          )}
        </div>
      )}

      {/* Material You 3 Filter Chips for Code Standards (QR Code first, followed by Barcode standards) */}
      <div
        ref={templateStripScroll.containerRef}
        data-testid="template-chips-scroll"
        {...templateStripScroll.scrollHandlers}
        className={`flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none ${templateStripScroll.dragClassName}`}
      >
        {codeStandardsList.map((stdItem) => {
          const isSelected = activeCodeFormat === stdItem.id;
          return (
            <button
              key={stdItem.id}
              type="button"
              data-testid={`code-standard-chip-${stdItem.id}`}
              onClick={() => {
                if (stdItem.id === 'QR_CODE') {
                  playTapSound();
                  setTemplate(lastQrTemplate);
                } else {
                  setTemplate('barcode');
                  handleSelectBarcodeFormat(stdItem.id);
                }
              }}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 shrink-0 ${
                isSelected
                  ? isDark
                    ? 'bg-[#a8f09b] text-[#0b3810] font-bold shadow-md'
                    : 'bg-[#2e6c31] text-white font-bold shadow-md'
                  : 'bg-[#1e1f23] text-[#c4c7c5] hover:bg-[#282a2f] border border-white/[0.04]'
              }`}
            >
              {stdItem.label}
            </button>
          );
        })}
      </div>

      {/* Main Grid: Form on Left, Live Preview on Right */}
      <div className="grid grid-cols-1 md:grid-cols-12 md:items-start gap-4">
        {/* Input Form Column (7 cols on desktop) */}
        <div className="md:col-span-7 bg-[#1e1f23] rounded-[28px] p-5 sm:p-6 space-y-4 shadow-xl border border-white/[0.04]">
          <h4 className="font-bold text-sm text-[#e3e2e6] flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${isDark ? 'bg-[#a8f09b]' : 'bg-[#2e6c31]'}`} />
            <span>{t.generatorTitle}</span>
          </h4>

          {!isBarcodeMode && (
            <div data-testid="qr-format-selector">
              <label className="text-xs font-semibold text-[#c4c7c5] block mb-2">
                {t.qrFormatSelectLabel}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {qrFormatsList.map((qrFmt) => {
                  const Icon = qrFmt.icon;
                  const isFmtSelected = template === qrFmt.id;
                  return (
                    <button
                      key={qrFmt.id}
                      type="button"
                      data-testid={`qr-format-chip-${qrFmt.id}`}
                      onClick={() => {
                        playTapSound();
                        setLastQrTemplate(qrFmt.id);
                        setTemplate(qrFmt.id);
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 ${
                        isFmtSelected
                          ? isDark
                            ? 'bg-[#a8f09b] text-[#0b3810] shadow-sm'
                            : 'bg-[#2e6c31] text-white shadow-sm'
                          : 'bg-[#282a2f] text-[#c4c7c5] hover:bg-[#33353a]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{qrFmt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {template === 'text' && (
            <div>
              <label className="text-xs font-semibold text-[#c4c7c5] block mb-1.5">
                {t.enterTextLabel}
              </label>
              <textarea
                rows={4}
                value={textContent}
                onChange={(e) => setTextContent(e.target.value)}
                placeholder={t.enterTextPlaceholder}
                className="w-full px-4 py-3 rounded-2xl bg-[#282a2f] text-sm text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] resize-none border-none"
              />
            </div>
          )}

          {template === 'url' && (
            <div>
              <label className="text-xs font-semibold text-[#c4c7c5] block mb-1.5">
                {t.enterUrlLabel}
              </label>
              <input
                type="url"
                value={urlContent}
                onChange={(e) => setUrlContent(e.target.value)}
                placeholder="https://example.com"
                className="w-full px-4 py-3 rounded-2xl bg-[#282a2f] text-sm text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none"
              />
            </div>
          )}

          {template === 'wifi' && (
            <div className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-[#c4c7c5] block mb-1">
                  {t.wifiSsidLabel}
                </label>
                <input
                  type="text"
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                  placeholder="Home_WiFi_5G"
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#282a2f] text-sm text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#c4c7c5] block mb-1">
                  {t.wifiPassLabel}
                </label>
                <input
                  type="text"
                  value={wifiPass}
                  onChange={(e) => setWifiPass(e.target.value)}
                  placeholder="SecretPassword"
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#282a2f] text-sm text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none"
                />
              </div>

              <div className="flex gap-3 sm:gap-4 items-end">
                <div className="flex-1 min-w-0">
                  <label className="text-[11px] font-medium text-[#8e918f] block mb-1.5">
                    {t.wifiAuthLabel}
                  </label>
                  <WifiAuthSelect
                    value={wifiAuth}
                    onChange={setWifiAuth}
                    lang={lang}
                    theme={theme}
                  />
                </div>

                <label className="flex items-center gap-2 cursor-pointer pb-2.5 shrink-0 text-xs text-[#c4c7c5]">
                  <input
                    type="checkbox"
                    checked={wifiHidden}
                    onChange={(e) => setWifiHidden(e.target.checked)}
                    className={`w-4 h-4 rounded bg-[#282a2f] border-none ${
                      isDark ? 'accent-[#a8f09b]' : 'accent-[#2e6c31]'
                    }`}
                  />
                  <span className="whitespace-nowrap">{t.wifiHiddenLabel}</span>
                </label>
              </div>
            </div>
          )}

          {template === 'ticket' && (
            <div className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-[#c4c7c5] block mb-1">
                  {t.ticketEventLabel}
                </label>
                <input
                  type="text"
                  value={ticketEvent}
                  onChange={(e) => setTicketEvent(e.target.value)}
                  placeholder={t.ticketEventPlaceholder}
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#282a2f] text-sm text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-[#8e918f] block mb-1">
                    {t.ticketSeatLabel}
                  </label>
                  <input
                    type="text"
                    value={ticketSeat}
                    onChange={(e) => setTicketSeat(e.target.value)}
                    placeholder="Row 5, Seat 12"
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#282a2f] text-xs text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-[#8e918f] block mb-1">
                    {t.ticketCodeLabel}
                  </label>
                  <input
                    type="text"
                    value={ticketCode}
                    onChange={(e) => setTicketCode(e.target.value)}
                    placeholder="TICK-9948201"
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#282a2f] text-xs text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none"
                  />
                </div>
              </div>
            </div>
          )}

          {template === 'loyalty' && (
            <div className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-[#c4c7c5] block mb-1">
                  {t.loyaltyStoreLabel}
                </label>
                <input
                  type="text"
                  value={loyaltyStore}
                  onChange={(e) => setLoyaltyStore(e.target.value)}
                  placeholder={t.loyaltyStorePlaceholder}
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#282a2f] text-sm text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#c4c7c5] block mb-1">
                  {t.loyaltyNumberLabel}
                </label>
                <input
                  type="text"
                  value={loyaltyNumber}
                  onChange={(e) => setLoyaltyNumber(e.target.value)}
                  placeholder="2984920194827"
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#282a2f] text-sm text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none font-mono"
                />
              </div>
            </div>
          )}

          {template === 'barcode' && (
            <div className="space-y-3.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-[#c4c7c5]">
                    {t.barcodeValueLabel}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setBarcodeValue(getSampleBarcodeValue(barcodeFormat));
                    }}
                    className={`text-[11px] font-semibold hover:underline flex items-center gap-1 ${
                      isDark ? 'text-[#a8f09b]' : 'text-[#2e6c31]'
                    }`}
                  >
                    <Wand2 className="w-3 h-3" />
                    <span>{t.barcodeSampleFill}</span>
                  </button>
                </div>
                {is2DBwippFormat(barcodeFormat) ? (
                  <textarea
                    rows={3}
                    value={barcodeValue}
                    onChange={(e) => setBarcodeValue(e.target.value)}
                    placeholder={getSampleBarcodeValue(barcodeFormat)}
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#282a2f] text-sm text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none font-mono resize-y"
                  />
                ) : (
                  <input
                    type="text"
                    value={barcodeValue}
                    onChange={(e) => setBarcodeValue(e.target.value)}
                    placeholder={getSampleBarcodeValue(barcodeFormat)}
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#282a2f] text-sm text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none font-mono"
                  />
                )}
              </div>

              {barcodeErrorText && (
                <div
                  className={`p-3 rounded-2xl text-xs flex items-center gap-2 border ${
                    isDark
                      ? 'bg-[#371e1d] text-[#ffdad6] border-[#ffb4ab]/20'
                      : 'bg-[#fde8e8] text-[#690005] border-[#b3261e]/20'
                  }`}
                >
                  <AlertCircle className={`w-4 h-4 shrink-0 ${isDark ? 'text-[#ffb4ab]' : 'text-[#b3261e]'}`} />
                  <span>{barcodeErrorText}</span>
                </div>
              )}
            </div>
          )}

          {template === 'vcard' && (
            <div className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-[#c4c7c5] block mb-1">
                  {t.vcardNameLabel}
                </label>
                <input
                  type="text"
                  value={vcardName}
                  onChange={(e) => setVcardName(e.target.value)}
                  placeholder="Alex Smith"
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#282a2f] text-sm text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-[#8e918f] block mb-1">
                    {t.vcardPhoneLabel}
                  </label>
                  <input
                    type="tel"
                    value={vcardPhone}
                    onChange={(e) => setVcardPhone(e.target.value)}
                    placeholder="+1 555 123-4567"
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#282a2f] text-xs text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-[#8e918f] block mb-1">
                    {t.vcardEmailLabel}
                  </label>
                  <input
                    type="email"
                    value={vcardEmail}
                    onChange={(e) => setVcardEmail(e.target.value)}
                    placeholder="alex@techcorp.com"
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#282a2f] text-xs text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#c4c7c5] block mb-1">
                  {t.vcardOrgLabel}
                </label>
                <input
                  type="text"
                  value={vcardOrg}
                  onChange={(e) => setVcardOrg(e.target.value)}
                  placeholder="Google, Lead Engineer"
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#282a2f] text-sm text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none"
                />
              </div>
            </div>
          )}

          {template === 'phone' && (
            <div>
              <label className="text-xs font-semibold text-[#c4c7c5] block mb-1.5">
                {t.phoneLabel}
              </label>
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+1 800 555-0199"
                className="w-full px-4 py-3 rounded-2xl bg-[#282a2f] text-sm text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none"
              />
            </div>
          )}

          {template === 'email' && (
            <div>
              <label className="text-xs font-semibold text-[#c4c7c5] block mb-1.5">
                {t.enterEmailLabel}
              </label>
              <input
                type="email"
                value={emailAddress}
                onChange={(e) => setEmailAddress(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-4 py-3 rounded-2xl bg-[#282a2f] text-sm text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none"
              />
            </div>
          )}

          {/* Organizing fields (Title, Folder, Notes) */}
          <div className="pt-3 border-t border-white/[0.04] space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-[#c4c7c5] block mb-1">
                  {t.nameForGallery}
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => {
                    setCustomTitle(e.target.value);
                    setTitleManuallyEdited(true);
                  }}
                  placeholder="Ectode"
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#282a2f] text-xs text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#c4c7c5] block mb-1.5">
                  {t.folderLabel}
                </label>
                <FolderSelect
                  folders={folders}
                  selectedFolderId={selectedFolderId}
                  onSelectFolder={(nextId) => {
                    setSelectedFolderId(nextId);
                    setFolderManuallyEdited(true);
                  }}
                  lang={lang}
                  theme={theme}
                  ariaLabel={t.folderLabel}
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-medium text-[#8e918f] block mb-1">
                {t.noteLabel}
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t.notePlaceholder}
                className="w-full px-4 py-2.5 rounded-2xl bg-[#282a2f] text-xs text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none"
              />
            </div>
          </div>
        </div>

        {/* Live Pristine Preview Column (5 cols on desktop) */}
        <div
          ref={previewCardRef}
          data-testid="preview-panel-card"
          style={
            customPreviewHeight !== null
              ? ({ '--preview-card-height': `${customPreviewHeight}px` } as CSSProperties)
              : undefined
          }
          className={`md:col-span-5 md:sticky md:top-20 md:self-start flex flex-col bg-[#1e1f23] rounded-[28px] p-4 sm:p-5 md:pb-2.5 shadow-xl gap-3.5 border border-white/[0.04] max-h-[calc(100dvh-10.5rem)] ${
            customPreviewHeight !== null
              ? 'md:max-h-none md:h-[var(--preview-card-height)]'
              : 'md:max-h-[calc(100dvh-14.5rem)]'
          } overflow-hidden`}
        >
          <div className="shrink-0 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#e3e2e6] flex items-center gap-1.5">
                <Sparkles className={`w-4 h-4 ${isDark ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
                {t.liveVectorPreview}
              </span>
              {showTurnstileMode && (
                <button
                  type="button"
                  onClick={() => {
                    if (!canGenerate) return;
                    playTapSound();
                    setShowTurnstile(true);
                  }}
                  disabled={!canGenerate}
                  className={`px-3 py-1.5 rounded-full disabled:opacity-40 text-xs font-semibold flex items-center gap-1 transition-colors active:scale-95 ${
                    isDark
                      ? 'bg-[#244927] hover:bg-[#2f5c33] text-[#c4fbb8]'
                      : 'bg-[#e8f5e9] hover:bg-[#d7eed9] text-[#1b5e20]'
                  }`}
                >
                  <Maximize2 className={`w-3 h-3 ${isDark ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
                  <span>{t.turnstileBtn}</span>
                </button>
              )}
            </div>

            {/* Clean Preview Center Card (pinned above scrollable controls) */}
            <div
              data-testid="preview-pinned-card"
              className="flex flex-col items-center justify-center p-3 sm:p-4 bg-[#1a1b1f] rounded-[24px] border border-white/[0.04]"
            >
              <div
                className={`rounded-3xl shadow-xl transition-all my-1 sm:my-1.5 border border-black/10 flex items-center justify-center ${
                  isWidePreview ? 'w-full px-4 py-4' : 'p-3 sm:p-3.5'
                } ${transparentBg ? 'bg-checkerboard' : ''}`}
                style={transparentBg ? undefined : { backgroundColor: bgColor }}
              >
                {isBarcodeMode && barcodeErrorText ? (
                  <div className={isWidePreview ? 'w-full h-32 sm:h-36 flex flex-col items-center justify-center text-center px-3 gap-2' : 'w-40 h-40 sm:w-48 sm:h-48 flex flex-col items-center justify-center text-center px-3 gap-2'}>
                    <Barcode className="w-8 h-8 text-slate-400" />
                    <span className="text-xs font-semibold text-slate-600">{barcodeErrorText}</span>
                  </div>
                ) : previewDataUrl ? (
                  <img
                    src={previewDataUrl}
                    alt={isBarcodeMode ? 'Barcode Preview' : 'QR Preview'}
                    className={
                      isWidePreview
                        ? 'w-full h-32 sm:h-36 object-contain'
                        : 'w-40 h-40 sm:w-48 sm:h-48 object-contain image-rendering-pixelated'
                    }
                  />
                ) : (
                  <div className={isWidePreview ? 'w-full h-32 sm:h-36 flex items-center justify-center' : 'w-40 h-40 sm:w-48 sm:h-48 flex items-center justify-center'}>
                    <div className={`w-6 h-6 border-2 ${isDark ? 'border-[#a8f09b]' : 'border-[#2e6c31]'} border-t-transparent rounded-full animate-spin`} />
                  </div>
                )}
              </div>
              <span className="text-xs text-[#8e918f] font-medium">
                {isBarcodeMode
                  ? `${getBarcodeFormatLabel(activeCodeFormat)} • ${t.pristineVectorQuality}`
                  : `${t.pristineVectorQuality} • ${t.eccCorrection}: ${ecc}`}
              </span>
            </div>
          </div>

          {/* Scrollable Palette, RGB, ECC, Advanced Style & Export Controls */}
          <div
            data-testid="preview-controls-scroll"
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain ectode-scroll-thin pr-1 space-y-3.5 pb-1"
          >
            {/* Material You Palette, Custom RGB Picker & ECC */}
            <div className="bg-[#1a1b1f] rounded-[24px] p-3.5 border border-white/[0.04] space-y-3.5">
            <CodeColorPicker
              fgColor={fgColor}
              bgColor={bgColor}
              onChange={({ fgColor: nextFg, bgColor: nextBg }) => {
                setFgColor(nextFg);
                if (nextBg.toLowerCase() !== bgColor.toLowerCase()) {
                  setTransparentBg(false);
                }
                setBgColor(nextBg);
              }}
              lang={lang}
              theme={theme}
              compactPresets
            />

            {!isBarcodeMode && (
              <div className="pt-2.5 border-t border-white/[0.04]">
                <label className="text-[11px] font-medium text-[#8e918f] block mb-2">
                  {t.eccLabel}
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(['L', 'M', 'Q', 'H'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setEcc(lvl);
                      }}
                      className={`py-2 rounded-full text-xs font-bold transition-colors ${
                        ecc === lvl
                          ? isDark
                            ? 'bg-[#a8f09b] text-[#0b3810] shadow-sm'
                            : 'bg-[#2e6c31] text-white shadow-sm'
                          : `bg-[#282a2f] text-[#c4c7c5] ${isDark ? 'hover:text-white' : 'hover:text-[#191c19]'}`
                      }`}
                    >
                      {lvl} {lvl === 'H' ? '(Max)' : ''}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Toggle Button for Advanced Style Customization (QR & Barcode) */}
            <div className={isBarcodeMode ? `pt-2.5 border-t space-y-2.5 ${isDark ? 'border-white/[0.06]' : 'border-black/[0.08]'}` : 'space-y-2.5'}>
              <button
                type="button"
                data-testid="toggle-advanced-qr-style"
                aria-expanded={showAdvancedStyle}
                onClick={() => {
                  playTapSound();
                  setShowAdvancedStyle((prev) => !prev);
                }}
                className={`w-full py-2.5 px-3.5 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 transition-colors border ${
                  showAdvancedStyle || hasCustomQrStyle
                    ? isDark
                      ? 'bg-[#244927]/80 hover:bg-[#244927] border-[#a8f09b]/35 text-[#c4fbb8]'
                      : 'bg-[#e8f5e9] hover:bg-[#dcefdc] border-[#2e6c31]/30 text-[#1b5e20]'
                    : isDark
                      ? 'bg-[#282a2f] hover:bg-[#33353a] border-white/[0.06] text-[#e3e2e6]'
                      : 'bg-[#eef1ec] hover:bg-[#e3e7e0] border-black/[0.06] text-[#191c19]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <SlidersHorizontal
                    className={`w-4 h-4 shrink-0 ${isDark ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`}
                  />
                  <span className="truncate">{t.moreCustomizationBtn}</span>
                </span>

                <span className="flex items-center gap-2 shrink-0">
                  {hasCustomQrStyle && (
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        isDark
                          ? 'bg-[#a8f09b]/20 text-[#a8f09b]'
                          : 'bg-[#2e6c31]/15 text-[#1b5e20]'
                      }`}
                    >
                      {t.customStyleActiveBadge}
                    </span>
                  )}
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      showAdvancedStyle ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>

              {showAdvancedStyle && (
                isBarcodeMode ? (
                  <div
                    data-testid="barcode-advanced-customizer"
                    className={`pt-3 border-t space-y-3 ${isDark ? 'border-white/[0.06]' : 'border-black/[0.08]'}`}
                  >
                    {hasCustomQrStyle && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            playTapSound();
                            setTransparentBg(false);
                            setUseGradient(false);
                            setGradientColor(DEFAULT_GRADIENT_COLOR);
                            setHideBarcodeText(false);
                            setBarcodeGradientPaletteOpen(false);
                          }}
                          data-testid="reset-custom-barcode-style"
                          className={`text-[11px] font-semibold flex items-center gap-1 px-2.5 py-1 rounded-full transition-colors ${
                            isDark
                              ? 'bg-[#282a2f] text-[#c4c7c5] hover:text-white'
                              : 'bg-[#e8ece4] text-[#404943] hover:text-[#191c19]'
                          }`}
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{t.resetCustomStyleBtn}</span>
                        </button>
                      </div>
                    )}

                    <div
                      className={`rounded-2xl p-3 border space-y-3 ${
                        isDark
                          ? 'bg-[#282a2f]/65 border-white/[0.05]'
                          : 'bg-[#f4f6f2] border-black/[0.06]'
                      }`}
                    >
                      <CompactToggle
                        label={t.transparentBgLabel}
                        checked={transparentBg}
                        isDark={isDark}
                        testId="barcode-toggle-transparent"
                        onToggle={() => setTransparentBg((prev) => !prev)}
                      />

                      {hasBarcodeTextOption && (
                        <div className={`pt-2.5 border-t ${isDark ? 'border-white/[0.06]' : 'border-black/[0.06]'}`}>
                          <CompactToggle
                            label={t.hideBarcodeTextLabel}
                            checked={hideBarcodeText}
                            isDark={isDark}
                            testId="barcode-toggle-hide-text"
                            onToggle={() => setHideBarcodeText((prev) => !prev)}
                          />
                        </div>
                      )}

                      <div className={`pt-2.5 border-t space-y-2.5 ${isDark ? 'border-white/[0.06]' : 'border-black/[0.06]'}`}>
                        <div className="flex items-center justify-between gap-2">
                          <CompactToggle
                            label={t.gradientLabel}
                            checked={useGradient}
                            isDark={isDark}
                            testId="barcode-toggle-gradient"
                            onToggle={() => {
                              if (useGradient) {
                                setBarcodeGradientPaletteOpen(false);
                              }
                              setUseGradient((prev) => !prev);
                            }}
                          />
                          {useGradient && (
                            <span
                              className={`h-3 w-12 rounded-full border shrink-0 ${
                                isDark ? 'border-white/20' : 'border-black/15'
                              }`}
                              style={{
                                background: `linear-gradient(90deg, ${fgColor}, ${gradientColor || DEFAULT_GRADIENT_COLOR})`,
                              }}
                              aria-hidden="true"
                            />
                          )}
                        </div>

                        {useGradient && (
                          <ColorHexInput
                            label={t.gradientEndColorLabel}
                            color={gradientColor || DEFAULT_GRADIENT_COLOR}
                            lang={lang}
                            theme={theme}
                            wideSwatch
                            paletteOpen={barcodeGradientPaletteOpen}
                            onTogglePalette={() => setBarcodeGradientPaletteOpen((prev) => !prev)}
                            testId="barcode-gradient-color"
                            onChange={(nextGrad) => setGradientColor(nextGrad)}
                          />
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <QrStyleCustomizer
                    value={{
                      fgColor,
                      bgColor,
                      shapeStyle,
                      transparentBg,
                      useGradient,
                      gradientColor,
                      borderStyle,
                      borderColor,
                      centerStyle,
                      centerColor,
                    }}
                    hasCustomizations={hasCustomQrStyle}
                    lang={lang}
                    theme={theme}
                    onReset={() => {
                      setShapeStyle('square');
                      setTransparentBg(false);
                      setUseGradient(false);
                      setGradientColor(DEFAULT_GRADIENT_COLOR);
                      setBorderStyle('square');
                      setBorderColor(undefined);
                      setCenterStyle('square');
                      setCenterColor(undefined);
                    }}
                    onChange={(next) => {
                      setFgColor(next.fgColor);
                      setBgColor(next.bgColor);
                      setShapeStyle(next.shapeStyle);
                      setTransparentBg(next.transparentBg);
                      setUseGradient(next.useGradient);
                      setGradientColor(next.gradientColor);
                      setBorderStyle(next.borderStyle);
                      setBorderColor(next.borderColor);
                      setCenterStyle(next.centerStyle);
                      setCenterColor(next.centerColor);
                    }}
                  />
                )
              )}
            </div>
          </div>

            {/* Export & Save Action Buttons */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={handleSave}
                disabled={savedSuccess || !canGenerate}
                className={`w-full py-3.5 px-5 rounded-full font-bold text-sm flex items-center justify-center gap-2 shadow-md active:scale-95 disabled:opacity-40 transition-all ${
                  isDark
                    ? 'bg-[#a8f09b] hover:brightness-105 text-[#0b3810]'
                    : 'bg-[#2e6c31] hover:bg-[#255928] text-white'
                }`}
              >
                {savedSuccess ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{editDraft?.existingId ? t.changesSavedToast : t.savedToGalleryGen}</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="w-4 h-4" />
                    <span>{editDraft?.existingId ? t.saveChangesBtn : t.saveToGalleryGen}</span>
                  </>
                )}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <DownloadButton
                  defaultFormat={defaultDownloadFormat}
                  onDownload={handleDownload}
                  downloaded={isDownloaded}
                  disabled={!canGenerate}
                  layout="compact"
                  menuPlacement="top"
                  lang={lang}
                  theme={theme}
                />
                <button
                  type="button"
                  onClick={handleCopyImage}
                  disabled={!canGenerate}
                  className="py-2.5 px-3 rounded-2xl bg-[#282a2f] hover:bg-[#33353a] disabled:opacity-40 text-[#e3e2e6] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  {copiedImage ? (
                    <Check className={`w-3.5 h-3.5 ${isDark ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
                  ) : (
                    <Copy className={`w-3.5 h-3.5 ${isDark ? 'text-[#d0bcff]' : 'text-[#6d28d9]'}`} />
                  )}
                  <span>{copiedImage ? t.copiedImage : t.copyImage}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Desktop Drag-to-Resize Handle */}
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label={t.resizePreviewHint}
            aria-valuemin={PREVIEW_PANEL_MIN_HEIGHT}
            aria-valuemax={PREVIEW_PANEL_MAX_HEIGHT}
            aria-valuenow={customPreviewHeight ?? undefined}
            tabIndex={0}
            title={t.resizePreviewHint}
            data-testid="preview-resize-handle"
            onPointerDown={handlePreviewResizePointerDown}
            onDoubleClick={() => {
              setCustomPreviewHeight(null);
              savePreviewPanelHeight(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                const currentHeight =
                  customPreviewHeight ??
                  previewCardRef.current?.getBoundingClientRect().height ??
                  600;
                const nextHeight = computeResizedPreviewHeight({
                  startHeight: currentHeight,
                  deltaY: e.key === 'ArrowDown' ? 32 : -32,
                  minHeight: PREVIEW_PANEL_MIN_HEIGHT,
                  maxHeight: PREVIEW_PANEL_MAX_HEIGHT,
                });
                setCustomPreviewHeight(nextHeight);
                savePreviewPanelHeight(nextHeight);
              } else if (e.key === 'Home' || e.key === 'Escape') {
                setCustomPreviewHeight(null);
                savePreviewPanelHeight(null);
              }
            }}
            className={`hidden md:flex shrink-0 items-center justify-center pt-2 pb-1 -mt-1 border-t cursor-ns-resize select-none touch-none group focus:outline-none ${
              isDark ? 'border-white/[0.05]' : 'border-black/[0.06]'
            }`}
          >
            <div
              className={`h-1.5 rounded-full transition-all ${
                isResizingPreview
                  ? isDark
                    ? 'w-20 bg-[#a8f09b]'
                    : 'w-20 bg-[#2e6c31]'
                  : isDark
                    ? 'w-14 bg-white/20 group-hover:w-20 group-hover:bg-[#a8f09b]/85 group-focus-visible:bg-[#a8f09b]'
                    : 'w-14 bg-black/20 group-hover:w-20 group-hover:bg-[#2e6c31]/85 group-focus-visible:bg-[#2e6c31]'
              }`}
            />
          </div>
        </div>
      </div>

      {showTurnstileMode && (
        <TurnstileModal
          isOpen={showTurnstile}
          onClose={() => setShowTurnstile(false)}
          title={customTitle || 'Ectode'}
          rawContent={rawQrString}
          codeFormat={activeCodeFormat}
          ecc={ecc}
          folderName={getLocalizedFolderName(selectedFolderId, folders.find((f) => f.id === selectedFolderId)?.name || '', lang)}
          lang={lang}
        />
      )}
    </div>
  );
}
