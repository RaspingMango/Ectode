import { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search,
  Plus,
  Star,
  Trash2,
  FolderInput,
  Maximize2,
  Download,
  Upload,
  QrCode,
  LayoutGrid,
  List as ListIcon,
  X,
  AlertCircle,
  FolderCog,
} from 'lucide-react';
import {
  Folder,
  StoredQrItem,
  filterAndSortQrItems,
  getBarcodeFormatLabel,
  is1DBarcodeFormat,
  isSquareCodeFormat,
  resolveSafeCodeFormat,
} from '../utils/qrLogic';
import { parseBackupPayload, type CustomQrTemplate } from '../utils/customTemplates';
import { generateQrDataUrl } from '../utils/qrRenderer';
import { getQrStyleCacheKey } from '../utils/qrStyle';
import { playTapSound, triggerHaptic } from '../utils/audio';
import { isTurnstileSupportedPlatform } from '../utils/brightness';
import { shouldPromptDeleteWarning } from '../utils/storage';
import { Language, TRANSLATIONS, getIntlLocale, getLocalizedFolderName } from '../utils/i18n';
import { ThemeMode } from '../utils/theme';
import { getFolderIcon } from './FolderSelect';
import { SortSelect } from './SortSelect';
import { ManageFoldersModal } from './ManageFoldersModal';
import { useMouseHorizontalScroll } from '../hooks/useMouseHorizontalScroll';

interface GalleryViewProps {
  items: StoredQrItem[];
  folders: Folder[];
  lang?: Language;
  theme?: ThemeMode;
  showWarnings?: boolean;
  onDisableWarnings?: () => void;
  onSelectItem: (item: StoredQrItem) => void;
  onOpenTurnstile: (item: StoredQrItem) => void;
  onToggleFavorite: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onMoveItem: (id: string, targetFolderId: string) => void;
  onOpenCreateFolder: () => void;
  onEditFolder: (folder: Folder) => void;
  onDeleteFolder: (folderId: string) => void;
  onReorderFolders: (fromIndex: number, toIndex: number) => void;
  onExportBackup: () => void;
  onImportBackup: (items: StoredQrItem[], customTemplates?: CustomQrTemplate[]) => void;
  onNavigateToScan: () => void;
  onNavigateToCreate: () => void;
}

export function GalleryView({
  items,
  folders,
  lang = 'ru',
  theme = 'dark',
  showWarnings = true,
  onDisableWarnings,
  onSelectItem,
  onOpenTurnstile,
  onToggleFavorite,
  onDeleteItem,
  onMoveItem,
  onOpenCreateFolder,
  onEditFolder,
  onDeleteFolder,
  onReorderFolders,
  onExportBackup,
  onImportBackup,
  onNavigateToScan,
  onNavigateToCreate,
}: GalleryViewProps) {
  const isDark = theme === 'dark';
  const t = TRANSLATIONS[lang];
  const showTurnstileMode = isTurnstileSupportedPlatform();
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'alphabetical' | 'favoritesFirst'>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [movingItemId, setMovingItemId] = useState<string | null>(null);
  const [itemToDelete, setItemToDelete] = useState<StoredQrItem | null>(null);
  const [dontShowDeleteWarningAgain, setDontShowDeleteWarningAgain] = useState(false);
  const [manageFoldersOpen, setManageFoldersOpen] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const folderStripScroll = useMouseHorizontalScroll<HTMLDivElement>();

  // If currently selected folder was deleted, reset filter to 'all'
  useEffect(() => {
    if (
      selectedFolderId !== 'all' &&
      selectedFolderId !== 'favorites' &&
      !folders.some((f) => f.id === selectedFolderId)
    ) {
      setSelectedFolderId('all');
    }
  }, [folders, selectedFolderId]);

  // Cached thumbnails keyed by render signature so edits/format changes refresh automatically
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const generatedKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    items.forEach((item) => {
      const format = resolveSafeCodeFormat(item.rawContent, item.codeFormat || 'QR_CODE');
      const styleKey = getQrStyleCacheKey(item.style);
      const cacheKey = `${item.id}|${item.rawContent}|${format}|${styleKey}`;
      if (!generatedKeysRef.current.has(cacheKey)) {
        generatedKeysRef.current.add(cacheKey);
        generateQrDataUrl(item.rawContent, {
          ...(item.style || {}),
          fgColor: item.style?.fgColor || '#000000',
          bgColor: item.style?.bgColor || '#ffffff',
          ecc: item.style?.ecc || 'M',
          margin: 1,
          width: 160,
          codeFormat: format,
        })
          .then((url) => {
            setThumbnails((prev) => ({ ...prev, [cacheKey]: url }));
          })
          .catch(() => {});
      }
    });
  }, [items]);

  const folderCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: items.length,
      favorites: items.filter((i) => i.isFavorite).length,
    };
    folders.forEach((f) => {
      counts[f.id] = items.filter((i) => i.folderId === f.id).length;
    });
    return counts;
  }, [items, folders]);

  const displayedItems = useMemo(() => {
    return filterAndSortQrItems(items, selectedFolderId, searchQuery, sortBy);
  }, [items, selectedFolderId, searchQuery, sortBy]);

  const getSourceBadge = (source: StoredQrItem['source']) => {
    switch (source) {
      case 'screen': return t.sourceScreen;
      case 'camera': return t.sourceCamera;
      case 'file': return t.sourceFile;
      case 'generated': return t.sourceGenerated;
      default: return 'QR';
    }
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

  return (
    <div className="flex flex-col h-full w-full max-w-4xl mx-auto px-4 py-2 space-y-4">
      {/* Search Bar & Controls */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-[#8e918f] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className={`w-full pl-7 ${searchQuery ? 'pr-8' : 'pr-2'} py-2.5 rounded-full bg-[#282a2f] text-xs sm:text-sm text-[#e3e2e6] placeholder:text-[#8e918f] focus:outline-none focus:ring-2 focus:ring-[#a8f09b] border-none shadow-sm transition-all`}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="w-6 h-6 rounded-full bg-white/[0.08] text-[#c4c7c5] hover:text-white absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Sort Selector */}
        <SortSelect
          value={sortBy}
          onChange={setSortBy}
          lang={lang}
          theme={theme}
        />

        {/* View mode toggle (hidden on narrow single-column mobile screens) */}
        <div className="hidden sm:flex bg-[#1e1f23] rounded-full p-1 border border-white/[0.06]">
          <button
            onClick={() => setViewMode('grid')}
            className={`p-1.5 rounded-full transition-colors ${
              viewMode === 'grid'
                ? isDark ? 'bg-[#394738] text-[#a8f09b]' : 'bg-[#e8f5e9] text-[#2e6c31]'
                : 'text-[#8e918f]'
            }`}
            aria-label="Grid"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={`p-1.5 rounded-full transition-colors ${
              viewMode === 'list'
                ? isDark ? 'bg-[#394738] text-[#a8f09b]' : 'bg-[#e8f5e9] text-[#2e6c31]'
                : 'text-[#8e918f]'
            }`}
            aria-label="List"
          >
            <ListIcon className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Material You 3 Filter Chips (Horizontal Scroll) + Pinned Folder Management Control */}
      <div className="flex items-center gap-2">
        <div
          ref={folderStripScroll.containerRef}
          data-testid="folder-chips-scroll"
          {...folderStripScroll.scrollHandlers}
          className={`flex-1 min-w-0 flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none ${folderStripScroll.dragClassName}`}
        >
          {/* 'All' chip */}
          <button
            onClick={() => {
              playTapSound();
              setSelectedFolderId('all');
            }}
            className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 flex items-center gap-2 shrink-0 ${
              selectedFolderId === 'all'
                ? isDark
                  ? 'bg-[#a8f09b] text-[#0b3810] font-bold shadow-md'
                  : 'bg-[#2e6c31] text-white font-bold shadow-md'
                : 'bg-[#1e1f23] text-[#c4c7c5] hover:bg-[#282a2f] border border-white/[0.04]'
            }`}
          >
            <span>{t.allCodesChip}</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
              selectedFolderId === 'all'
                ? isDark ? 'bg-[#0b3810]/20 text-[#0b3810]' : 'bg-white/20 text-white'
                : 'bg-[#282a2f] text-[#8e918f]'
            }`}>
              {folderCounts.all}
            </span>
          </button>

          {/* 'Favorites' chip */}
          <button
            onClick={() => {
              playTapSound();
              setSelectedFolderId('favorites');
            }}
            className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 flex items-center gap-2 shrink-0 ${
              selectedFolderId === 'favorites'
                ? 'bg-[#ffdcc2] text-[#2e1500] font-bold shadow-md'
                : 'bg-[#1e1f23] text-[#c4c7c5] hover:bg-[#282a2f] border border-white/[0.04]'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${selectedFolderId === 'favorites' ? 'fill-[#2e1500]' : isDark ? 'fill-[#ffdcc2] text-[#ffdcc2]' : 'fill-[#d97706] text-[#d97706]'}`} />
            <span>{t.favoritesChip}</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
              selectedFolderId === 'favorites' ? 'bg-[#2e1500]/20 text-[#2e1500]' : 'bg-[#282a2f] text-[#8e918f]'
            }`}>
              {folderCounts.favorites}
            </span>
          </button>

          {/* Folder items as M3 Filter Chips with localized names */}
          {folders.map((f) => {
            const isSelected = selectedFolderId === f.id;
            const count = folderCounts[f.id] || 0;
            const localizedName = getLocalizedFolderName(f.id, f.name, lang);
            return (
              <button
                key={f.id}
                onClick={() => {
                  playTapSound();
                  setSelectedFolderId(f.id);
                }}
                className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 flex items-center gap-2 shrink-0 ${
                  isSelected
                    ? isDark
                      ? 'bg-[#394738] text-[#a8f09b] font-bold shadow-md border border-[#a8f09b]/30'
                      : 'bg-[#e8f5e9] text-[#1b5e20] font-bold shadow-sm border border-[#2e6c31]/30'
                    : 'bg-[#1e1f23] text-[#c4c7c5] hover:bg-[#282a2f] border border-white/[0.04]'
                }`}
              >
                <span className="shrink-0" style={{ color: f.color }}>
                  {getFolderIcon(f, "w-3.5 h-3.5")}
                </span>
                <span>{localizedName}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                  isSelected
                    ? isDark ? 'bg-[#244927] text-[#c4fbb8]' : 'bg-[#2e6c31]/15 text-[#1b5e20]'
                    : 'bg-[#282a2f] text-[#8e918f]'
                }`}>
                  {count}
                </span>
              </button>
            );
          })}

          {/* New Folder chip placed as the last item in the scrollable folder strip */}
          <button
            type="button"
            data-testid="new-folder-chip"
            onClick={() => {
              playTapSound();
              onOpenCreateFolder();
            }}
            className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap border border-dashed transition-colors flex items-center gap-1.5 shrink-0 ${
              isDark
                ? 'bg-[#1e1f23] border-[#a8f09b]/50 text-[#a8f09b] hover:bg-[#a8f09b]/10'
                : 'bg-white border-[#2e6c31]/50 text-[#2e6c31] hover:bg-[#2e6c31]/10'
            }`}
            aria-label={t.newFolderChip}
            title={t.newFolderChip}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>{t.newFolderChip}</span>
          </button>
        </div>

        {/* Pinned Manage Folders action */}
        <div
          data-testid="pinned-folder-actions"
          className={`flex items-center gap-1.5 shrink-0 pb-1 pl-2 border-l ${
            isDark ? 'border-white/[0.08]' : 'border-black/[0.08]'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setManageFoldersOpen(true);
            }}
            className={`h-8 w-8 sm:w-auto px-0 sm:px-3 rounded-full text-xs font-bold whitespace-nowrap transition-colors flex items-center justify-center sm:gap-1.5 shrink-0 border ${
              isDark
                ? 'bg-[#244927] hover:bg-[#2f5c33] text-[#c4fbb8] border-[#a8f09b]/25'
                : 'bg-[#e8f5e9] hover:bg-[#d7eed9] text-[#1b5e20] border-[#2e6c31]/25'
            }`}
            aria-label={t.manageFoldersTitle}
            title={t.manageFoldersTitle}
          >
            <FolderCog className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
            <span className="hidden sm:inline">{t.manageFoldersBtn}</span>
          </button>
        </div>
      </div>

      {/* Main Grid / List of Items (Material You 3 Cards) */}
      {displayedItems.length === 0 ? (
        <div className="flex-1 min-h-[300px] flex flex-col items-center justify-center p-8 text-center bg-[#1e1f23] rounded-[28px] space-y-4 border border-white/[0.04]">
          <div className="w-16 h-16 rounded-full bg-[#282a2f] flex items-center justify-center text-[#8e918f]">
            <QrCode className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h4 className="font-bold text-base text-[#e3e2e6]">
              {searchQuery ? t.emptySearchTitle : t.emptyTitle}
            </h4>
            <p className="text-xs text-[#8e918f] max-w-xs leading-relaxed">
              {searchQuery ? t.emptySearchDesc : t.emptyDesc}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => {
                playTapSound();
                onNavigateToScan();
              }}
              className={`py-2.5 px-5 rounded-full active:scale-95 font-bold text-xs transition-all shadow-sm ${
                isDark
                  ? 'bg-[#a8f09b] hover:brightness-105 text-[#0b3810]'
                  : 'bg-[#2e6c31] hover:bg-[#255928] text-white'
              }`}
            >
              {t.scanFirstBtn}
            </button>
            <button
              onClick={() => {
                playTapSound();
                onNavigateToCreate();
              }}
              className="py-2.5 px-5 rounded-full bg-[#282a2f] hover:bg-[#33353a] text-[#e3e2e6] font-semibold text-xs transition-colors"
            >
              {t.createFirstBtn}
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`grid gap-3.5 ${
            viewMode === 'grid'
              ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              : 'grid-cols-1'
          }`}
        >
          {displayedItems.map((item) => {
            const folder = folders.find((f) => f.id === item.folderId) || folders[0];
            const localizedFolderName = getLocalizedFolderName(folder.id, folder.name, lang);
            const dateStr = new Date(item.createdAt).toLocaleDateString(getIntlLocale(lang), {
              day: 'numeric',
              month: 'short',
            });

            return (
              <div
                key={item.id}
                className="group relative bg-[#1e1f23] hover:bg-[#24262b] rounded-[24px] p-4 transition-all duration-200 shadow-md hover:shadow-xl hover:-translate-y-0.5 flex flex-col justify-between border border-white/[0.04]"
              >
                {/* Top Row: Folder Tag & Favorite Star */}
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-[#282a2f] text-[#e3e2e6]">
                    <span className="shrink-0" style={{ color: folder.color }}>
                      {getFolderIcon(folder, "w-3 h-3")}
                    </span>
                    <span className="truncate max-w-[130px]">{localizedFolderName}</span>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      playTapSound();
                      onToggleFavorite(item.id);
                    }}
                    className="w-8 h-8 rounded-full bg-white/[0.04] hover:bg-white/[0.08] flex items-center justify-center transition-colors"
                    aria-label="Favorite"
                  >
                    <Star
                      className={`w-4 h-4 ${
                        item.isFavorite
                          ? isDark
                            ? 'fill-[#ffdcc2] text-[#ffdcc2]'
                            : 'fill-[#d97706] text-[#d97706]'
                          : 'text-[#8e918f]'
                      }`}
                    />
                  </button>
                </div>

                {/* Center Content: Crisp Code Thumbnail + Info */}
                <div
                  onClick={() => {
                    playTapSound();
                    onSelectItem(item);
                  }}
                  className="flex items-start gap-3.5 cursor-pointer select-none"
                >
                  {(() => {
                    const format = resolveSafeCodeFormat(item.rawContent, item.codeFormat || 'QR_CODE');
                    const isWideThumb = !isSquareCodeFormat(format);
                    const bgColor = item.style?.bgColor || '#ffffff';
                    const isTransparent = Boolean(item.style?.transparentBg);
                    const cacheKey = `${item.id}|${item.rawContent}|${format}|${getQrStyleCacheKey(item.style)}`;
                    const thumbUrl = thumbnails[cacheKey];

                    return (
                      <div
                        className={`shrink-0 p-1.5 rounded-2xl shadow-sm flex items-center justify-center overflow-hidden border border-black/10 ${
                          isWideThumb
                            ? 'w-24 h-16 sm:w-28 sm:h-18'
                            : 'w-18 h-18 sm:w-20 sm:h-20'
                        } ${isTransparent ? 'bg-checkerboard' : ''}`}
                        style={isTransparent ? undefined : { backgroundColor: bgColor }}
                      >
                        {thumbUrl ? (
                          <img
                            src={thumbUrl}
                            alt={item.title}
                            className={`w-full h-full object-contain ${isWideThumb ? '' : 'image-rendering-pixelated'}`}
                          />
                        ) : (
                          <div className="w-4 h-4 border-2 border-slate-400 border-t-slate-800 rounded-full animate-spin" />
                        )}
                      </div>
                    );
                  })()}

                  <div className="flex-1 min-w-0">
                    <h5 className={`font-bold text-sm text-[#e3e2e6] transition-colors leading-tight line-clamp-2 ${
                      isDark ? 'group-hover:text-[#a8f09b]' : 'group-hover:text-[#2e6c31]'
                    }`}>
                      {item.title}
                    </h5>
                    {item.notes && (
                      <p className="text-xs text-[#8e918f] mt-1 line-clamp-1">
                        {item.notes}
                      </p>
                    )}
                    <div className="flex items-center flex-wrap gap-1.5 mt-2 text-[10px] text-[#8e918f]">
                      {is1DBarcodeFormat(item.codeFormat) && (
                        <span className={`px-2 py-0.5 rounded-md font-bold ${
                          isDark ? 'bg-[#244927] text-[#a8f09b]' : 'bg-[#e8f5e9] text-[#2e6c31]'
                        }`}>
                          {getBarcodeFormatLabel(item.codeFormat)}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-md bg-[#282a2f]">{getSourceBadge(item.source)}</span>
                      <span>{dateStr}</span>
                    </div>
                  </div>
                </div>

                {/* Quick Action Footer */}
                <div
                  className={`flex items-center ${
                    showTurnstileMode ? 'justify-between' : 'justify-end md:justify-between'
                  } pt-3 mt-3 border-t border-white/[0.04]`}
                >
                  {showTurnstileMode && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        playTapSound();
                        onOpenTurnstile(item);
                      }}
                      className={`py-1.5 px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors active:scale-95 shadow-sm ${
                        isDark
                          ? 'bg-[#244927] hover:bg-[#2f5c33] text-[#c4fbb8]'
                          : 'bg-[#e8f5e9] hover:bg-[#d7eed9] text-[#1b5e20]'
                      }`}
                      title={t.turnstileBtn}
                    >
                      <Maximize2 className={`w-3.5 h-3.5 ${isDark ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
                      <span>{t.turnstileBtn}</span>
                    </button>
                  )}

                  <div
                    className={`flex items-center ${
                      showTurnstileMode ? 'gap-1' : 'gap-1.5 md:w-full md:justify-between md:gap-2'
                    }`}
                  >
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          playTapSound();
                          setMovingItemId(movingItemId === item.id ? null : item.id);
                        }}
                        className={`rounded-full bg-[#282a2f] hover:bg-[#33353a] text-[#c4c7c5] hover:text-[#e3e2e6] flex items-center justify-center transition-colors ${
                          showTurnstileMode
                            ? 'w-8 h-8'
                            : 'w-8 h-8 md:w-auto md:px-3 md:gap-1.5 text-xs font-semibold'
                        }`}
                        title={t.moveToFolderTooltip}
                        aria-label={t.moveToFolderTooltip}
                      >
                        <FolderInput className={showTurnstileMode ? 'w-4 h-4' : 'w-4 h-4 md:w-3.5 md:h-3.5 shrink-0'} />
                        {!showTurnstileMode && (
                          <span className="hidden md:inline whitespace-nowrap">{t.moveBtn}</span>
                        )}
                      </button>

                      {movingItemId === item.id && (
                        <div
                          className={`absolute bottom-full mb-1 z-30 w-48 bg-[#282a2f] border border-white/[0.08] rounded-2xl shadow-2xl p-2 space-y-1 animate-in fade-in ${
                            showTurnstileMode ? 'right-0' : 'right-0 md:left-0 md:right-auto'
                          }`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="text-[10px] uppercase font-bold text-[#8e918f] px-2 py-1">
                            {t.moveToTitle}
                          </div>
                          {folders.map((f) => (
                            <button
                              key={f.id}
                              onClick={() => {
                                playTapSound();
                                onMoveItem(item.id, f.id);
                                setMovingItemId(null);
                              }}
                              className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs flex items-center gap-2 transition-colors ${
                                item.folderId === f.id
                                  ? isDark
                                    ? 'text-[#a8f09b] font-bold bg-[#394738]/60 hover:bg-[#394738]/80'
                                    : 'text-[#1b5e20] font-bold bg-[#e8f5e9] hover:bg-[#d7eed9]'
                                  : isDark
                                    ? 'text-[#e3e2e6] hover:bg-[#33353a]'
                                    : 'text-[#191c19] hover:bg-[#dfe5dc]'
                              }`}
                            >
                              <span className="shrink-0" style={{ color: f.color }}>
                                {getFolderIcon(f, "w-3.5 h-3.5")}
                              </span>
                              <span className="truncate">{getLocalizedFolderName(f.id, f.name, lang)}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        playTapSound();
                        setMovingItemId(null);
                        if (!shouldPromptDeleteWarning(showWarnings)) {
                          onDeleteItem(item.id);
                          return;
                        }
                        setDontShowDeleteWarningAgain(false);
                        setItemToDelete(item);
                      }}
                      className={`rounded-full flex items-center justify-center transition-colors ${
                        showTurnstileMode
                          ? 'w-8 h-8'
                          : 'w-8 h-8 md:w-auto md:px-3 md:gap-1.5 text-xs font-semibold'
                      } ${
                        isDark
                          ? 'bg-[#282a2f] hover:bg-[#93000a] text-[#c4c7c5] hover:text-[#ffdad6]'
                          : 'bg-[#eef1ec] hover:bg-[#fde8e8] text-[#404943] hover:text-[#b3261e]'
                      }`}
                      title={t.deleteTooltip}
                      aria-label={`${t.deleteTooltip}: ${item.title}`}
                    >
                      <Trash2 className={showTurnstileMode ? 'w-4 h-4' : 'w-4 h-4 md:w-3.5 md:h-3.5 shrink-0'} />
                      {!showTurnstileMode && (
                        <span className="hidden md:inline whitespace-nowrap">{t.deleteBtn}</span>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {importError && (
        <div className={`p-3 rounded-2xl text-xs flex items-center justify-between gap-2 border ${
          isDark
            ? 'bg-[#371e1d] text-[#ffdad6] border-[#ffb4ab]/20'
            : 'bg-[#fde8e8] text-[#690005] border-[#b3261e]/20'
        }`}>
          <div className="flex items-center gap-2">
            <AlertCircle className={`w-4 h-4 shrink-0 ${isDark ? 'text-[#ffb4ab]' : 'text-[#b3261e]'}`} />
            <span>{importError}</span>
          </div>
          <button
            type="button"
            onClick={() => setImportError(null)}
            className="p-1 rounded-full hover:bg-white/10"
            aria-label="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Backup and Restore Bar */}
      <div className="pt-4 border-t border-white/[0.04] flex flex-wrap items-center justify-end gap-2 text-xs text-[#8e918f]">
        <button
          onClick={() => {
            playTapSound();
            onExportBackup();
          }}
          className="px-3.5 py-1.5 rounded-full bg-[#1e1f23] hover:bg-[#282a2f] text-[#c4c7c5] hover:text-[#e3e2e6] text-xs font-semibold flex items-center gap-1.5 transition-colors border border-white/[0.04]"
        >
          <Download className={`w-3.5 h-3.5 ${isDark ? 'text-[#a8f09b]' : 'text-[#2e6c31]'}`} />
          <span>{t.backupBtn}</span>
        </button>

        <label className="px-3.5 py-1.5 rounded-full bg-[#1e1f23] hover:bg-[#282a2f] text-[#c4c7c5] hover:text-[#e3e2e6] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-white/[0.04]">
          <Upload className={`w-3.5 h-3.5 ${isDark ? 'text-[#a8c7fa]' : 'text-[#1d4ed8]'}`} />
          <span>{t.restoreBtn}</span>
          <input
            type="file"
            accept=".json"
            onChange={handleFileImport}
            className="hidden"
          />
        </label>
      </div>

      {/* Delete Confirmation Dialog (replaces window.confirm for iframe compatibility) */}
      {itemToDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          aria-label={t.deleteConfirmTitle}
          onClick={() => setItemToDelete(null)}
        >
          <div
            className={`w-full max-w-sm rounded-[28px] p-6 shadow-2xl space-y-4 border ${
              isDark ? 'bg-[#1e1f23] text-[#e3e2e6] border-white/[0.08]' : 'bg-white text-[#191c19] border-black/[0.08]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                isDark ? 'bg-[#93000a]/25 text-[#ffb4ab]' : 'bg-[#fde8e8] text-[#b3261e]'
              }`}>
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h3 className="font-bold text-base leading-tight">
                  {t.deleteConfirmTitle}
                </h3>
                <p className={`text-xs leading-relaxed ${isDark ? 'text-[#c4c7c5]' : 'text-[#404943]'}`}>
                  {t.deleteConfirm}
                </p>
                <p className="text-xs font-bold truncate pt-0.5">
                  «{itemToDelete.title}»
                </p>
              </div>
            </div>

            <label
              className={`flex items-center gap-2.5 cursor-pointer select-none pt-1 text-xs font-medium ${
                isDark ? 'text-[#c4c7c5]' : 'text-[#404943]'
              }`}
            >
              <input
                type="checkbox"
                data-testid="delete-dont-show-again"
                checked={dontShowDeleteWarningAgain}
                onChange={(e) => setDontShowDeleteWarningAgain(e.target.checked)}
                className={`w-4 h-4 rounded cursor-pointer shrink-0 ${
                  isDark ? 'accent-[#a8f09b]' : 'accent-[#2e6c31]'
                }`}
              />
              <span>{t.dontShowAgainLabel}</span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setDontShowDeleteWarningAgain(false);
                  setItemToDelete(null);
                }}
                className={`px-4 py-2.5 rounded-full text-xs font-semibold transition-colors ${
                  isDark ? 'bg-[#282a2f] hover:bg-[#33353a] text-[#e3e2e6]' : 'bg-[#eef1ec] hover:bg-[#e2e6df] text-[#191c19]'
                }`}
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  if (dontShowDeleteWarningAgain) {
                    onDisableWarnings?.();
                  }
                  onDeleteItem(itemToDelete.id);
                  setDontShowDeleteWarningAgain(false);
                  setItemToDelete(null);
                }}
                className={`px-5 py-2.5 rounded-full hover:brightness-110 active:scale-95 text-xs font-bold transition-all shadow-sm ${
                  isDark ? 'bg-[#93000a] text-[#ffdad6]' : 'bg-[#b3261e] text-white'
                }`}
              >
                {t.deleteBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manage Folders Modal (Hold to Reorder / Create / Edit / Delete) */}
      <ManageFoldersModal
        isOpen={manageFoldersOpen}
        folders={folders}
        folderCounts={folderCounts}
        lang={lang}
        theme={theme}
        onClose={() => setManageFoldersOpen(false)}
        onOpenCreateFolder={onOpenCreateFolder}
        onEditFolder={onEditFolder}
        onDeleteFolder={onDeleteFolder}
        onReorderFolders={onReorderFolders}
      />
    </div>
  );
}
