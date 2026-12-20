import { useEffect, useRef, useState } from 'react';
import {
  CopyPlus,
  GripVertical,
  LayoutTemplate,
  Pencil,
  Plus,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import type { CustomQrTemplate } from '../utils/customTemplates';
import {
  SlotRect,
  clampDragOffset,
  computeDragBounds,
  computeDragTargetIndex,
  computeSiblingShiftY,
} from '../utils/folderDrag';
import { Language, TRANSLATIONS } from '../utils/i18n';
import { ThemeMode } from '../utils/theme';
import { playTapSound, triggerHaptic } from '../utils/audio';
import { shouldPromptDeleteWarning } from '../utils/storage';
import { getFolderIconByName } from './FolderSelect';

interface ManageTemplatesModalProps {
  isOpen: boolean;
  templates: CustomQrTemplate[];
  selectedTemplateId?: string | null;
  showWarnings?: boolean;
  lang?: Language;
  theme?: ThemeMode;
  onClose: () => void;
  onSelectTemplate: (template: CustomQrTemplate) => void;
  onOpenCreateTemplate: () => void;
  onEditTemplate: (template: CustomQrTemplate) => void;
  onDuplicateTemplate: (template: CustomQrTemplate) => void;
  onShareTemplate: (template: CustomQrTemplate) => void;
  onDeleteTemplate: (templateId: string) => void;
  onReorderTemplates: (fromIndex: number, toIndex: number) => void;
}

interface DragPreviewState {
  initialIndex: number;
  hoverIndex: number;
  slots: SlotRect[];
}

interface DragSession {
  templateId: string;
  initialIndex: number;
  anchorClientY: number;
  startScrollTop: number;
  latestClientY: number;
  slots: SlotRect[];
  hoverIndex: number;
  offsetY: number;
  pointerId: number;
}

const HOLD_TO_DRAG_MS = 200;
const GRIP_HOLD_TO_DRAG_MS = 50;
const CANCEL_SCROLL_THRESHOLD_PX = 8;
const AUTO_SCROLL_EDGE_PX = 36;
const AUTO_SCROLL_STEP_PX = 6;

export function ManageTemplatesModal({
  isOpen,
  templates,
  selectedTemplateId = null,
  showWarnings = true,
  lang = 'ru',
  theme = 'dark',
  onClose,
  onSelectTemplate,
  onOpenCreateTemplate,
  onEditTemplate,
  onDuplicateTemplate,
  onShareTemplate,
  onDeleteTemplate,
  onReorderTemplates,
}: ManageTemplatesModalProps) {
  const isDark = theme === 'dark';
  const t = TRANSLATIONS[lang];

  const [templatePendingDelete, setTemplatePendingDelete] = useState<CustomQrTemplate | null>(null);
  const [draggingTemplateId, setDraggingTemplateId] = useState<string | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [dragPreview, setDragPreview] = useState<DragPreviewState | null>(null);

  const templatesRef = useRef<CustomQrTemplate[]>(templates);
  templatesRef.current = templates;

  const onReorderRef = useRef(onReorderTemplates);
  onReorderRef.current = onReorderTemplates;

  const listRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoScrollRafRef = useRef<number | null>(null);
  const dragSessionRef = useRef<DragSession | null>(null);

  const clearHoldTimer = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const stopAutoScroll = () => {
    if (autoScrollRafRef.current !== null) {
      cancelAnimationFrame(autoScrollRafRef.current);
      autoScrollRafRef.current = null;
    }
  };

  const resetDragState = () => {
    clearHoldTimer();
    stopAutoScroll();
    dragSessionRef.current = null;
    setDraggingTemplateId(null);
    setDragOffsetY(0);
    setDragPreview(null);
  };

  useEffect(() => {
    if (!isOpen) {
      resetDragState();
      setTemplatePendingDelete(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (templatePendingDelete) {
          setTemplatePendingDelete(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, templatePendingDelete, onClose]);

  useEffect(() => {
    return () => {
      clearHoldTimer();
      stopAutoScroll();
    };
  }, []);

  if (!isOpen) return null;

  const updateDragPosition = (clientY: number) => {
    const session = dragSessionRef.current;
    if (!session) return;

    session.latestClientY = clientY;
    const listEl = listRef.current;
    const scrollDelta = listEl ? listEl.scrollTop - session.startScrollTop : 0;
    const rawOffsetY = clientY - session.anchorClientY + scrollDelta;

    const viewportTop = listEl ? listEl.scrollTop + 2 : undefined;
    const viewportBottom = listEl
      ? listEl.scrollTop + listEl.clientHeight - 2
      : undefined;

    const bounds = computeDragBounds(
      session.slots,
      session.initialIndex,
      viewportTop,
      viewportBottom
    );
    const clampedOffset = clampDragOffset(rawOffsetY, bounds);
    const nextTargetIndex = computeDragTargetIndex(
      session.slots,
      session.initialIndex,
      clampedOffset
    );

    session.offsetY = clampedOffset;
    setDragOffsetY(clampedOffset);

    if (nextTargetIndex !== session.hoverIndex) {
      session.hoverIndex = nextTargetIndex;
      triggerHaptic(12);
      setDragPreview({
        initialIndex: session.initialIndex,
        hoverIndex: nextTargetIndex,
        slots: session.slots,
      });
    }
  };

  const runAutoScrollLoop = () => {
    const session = dragSessionRef.current;
    const listEl = listRef.current;
    if (!session || !listEl) {
      autoScrollRafRef.current = null;
      return;
    }

    if (listEl.scrollHeight > listEl.clientHeight) {
      const listRect = listEl.getBoundingClientRect();
      const pointerY = session.latestClientY;
      let delta = 0;

      if (pointerY < listRect.top + AUTO_SCROLL_EDGE_PX && listEl.scrollTop > 0) {
        delta = -AUTO_SCROLL_STEP_PX;
      } else if (
        pointerY > listRect.bottom - AUTO_SCROLL_EDGE_PX &&
        listEl.scrollTop < listEl.scrollHeight - listEl.clientHeight
      ) {
        delta = AUTO_SCROLL_STEP_PX;
      }

      if (delta !== 0) {
        const prevScrollTop = listEl.scrollTop;
        listEl.scrollTop = Math.max(
          0,
          Math.min(listEl.scrollHeight - listEl.clientHeight, prevScrollTop + delta)
        );
        if (listEl.scrollTop !== prevScrollTop) {
          updateDragPosition(pointerY);
        }
      }
    }

    autoScrollRafRef.current = requestAnimationFrame(runAutoScrollLoop);
  };

  const startDrag = (templateId: string, anchorClientY: number, pointerId: number) => {
    clearHoldTimer();
    const list = templatesRef.current;
    const initialIndex = list.findIndex((item) => item.id === templateId);
    if (initialIndex === -1 || list.length < 2) return;

    const listEl = listRef.current;
    const listRect = listEl?.getBoundingClientRect();
    const startScrollTop = listEl ? listEl.scrollTop : 0;

    const slots: SlotRect[] = list.map((item) => {
      const el = rowRefs.current[item.id];
      if (!el) {
        return { top: 0, height: 64 };
      }
      const rect = el.getBoundingClientRect();
      return {
        top: listRect ? rect.top - listRect.top + startScrollTop : rect.top,
        height: rect.height,
      };
    });

    dragSessionRef.current = {
      templateId,
      initialIndex,
      anchorClientY,
      startScrollTop,
      latestClientY: anchorClientY,
      slots,
      hoverIndex: initialIndex,
      offsetY: 0,
      pointerId,
    };

    try {
      rowRefs.current[templateId]?.setPointerCapture?.(pointerId);
    } catch {
      // Ignore synthetic pointer events in non-browser/test environments
    }

    setDraggingTemplateId(templateId);
    setDragOffsetY(0);
    setDragPreview({
      initialIndex,
      hoverIndex: initialIndex,
      slots,
    });
    setTemplatePendingDelete(null);
    playTapSound();
    triggerHaptic(25);

    stopAutoScroll();
    autoScrollRafRef.current = requestAnimationFrame(runAutoScrollLoop);
  };

  const handleRowPointerDown = (
    e: React.PointerEvent<HTMLElement>,
    tpl: CustomQrTemplate,
    isGripHandle: boolean
  ) => {
    if (e.button !== 0 || templatesRef.current.length < 2) return;
    if (!isGripHandle && (e.target as HTMLElement).closest('button')) {
      return;
    }

    if (isGripHandle) {
      e.stopPropagation();
    }

    const startX = e.clientX;
    const startY = e.clientY;
    const activePointerId = e.pointerId;
    let latestY = startY;
    let cleanedUp = false;

    clearHoldTimer();

    holdTimerRef.current = setTimeout(() => {
      if (!cleanedUp && !dragSessionRef.current) {
        startDrag(tpl.id, latestY, activePointerId);
      }
    }, isGripHandle ? GRIP_HOLD_TO_DRAG_MS : HOLD_TO_DRAG_MS);

    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== activePointerId) return;
      latestY = moveEvent.clientY;

      if (!dragSessionRef.current) {
        const dx = Math.abs(moveEvent.clientX - startX);
        const dy = Math.abs(moveEvent.clientY - startY);

        if (isGripHandle && dy > 4) {
          startDrag(tpl.id, startY, activePointerId);
          moveEvent.preventDefault();
          updateDragPosition(moveEvent.clientY);
          return;
        }

        if (dx > CANCEL_SCROLL_THRESHOLD_PX || dy > CANCEL_SCROLL_THRESHOLD_PX) {
          cleanup(false);
        }
        return;
      }

      if (dragSessionRef.current.templateId !== tpl.id) return;
      moveEvent.preventDefault();
      updateDragPosition(moveEvent.clientY);
    };

    const cleanup = (commitDrop: boolean) => {
      if (cleanedUp) return;
      cleanedUp = true;
      clearHoldTimer();
      stopAutoScroll();
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);

      const session = dragSessionRef.current;
      if (session && session.templateId === tpl.id) {
        try {
          rowRefs.current[tpl.id]?.releasePointerCapture?.(session.pointerId);
        } catch {
          // Ignore if capture was already released
        }

        const { initialIndex, hoverIndex } = session;
        dragSessionRef.current = null;
        setDraggingTemplateId(null);
        setDragOffsetY(0);
        setDragPreview(null);

        if (commitDrop && hoverIndex !== initialIndex) {
          onReorderRef.current(initialIndex, hoverIndex);
        }
      }
    };

    const handlePointerUp = (endEvent: PointerEvent) => {
      if (endEvent.pointerId !== activePointerId) return;
      cleanup(true);
    };

    const handlePointerCancel = (cancelEvent: PointerEvent) => {
      if (cancelEvent.pointerId !== activePointerId) return;
      cleanup(false);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
  };

  const handleGripKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (e.key === 'ArrowUp' && index > 0) {
      e.preventDefault();
      playTapSound();
      triggerHaptic(15);
      onReorderTemplates(index, index - 1);
    } else if (e.key === 'ArrowDown' && index < templates.length - 1) {
      e.preventDefault();
      playTapSound();
      triggerHaptic(15);
      onReorderTemplates(index, index + 1);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={t.customTplManageTitle}
      data-testid="manage-templates-modal"
      onClick={() => {
        setTemplatePendingDelete(null);
        onClose();
      }}
    >
      <div
        className={`w-full max-w-md rounded-[28px] p-4 sm:p-6 shadow-2xl space-y-4 border max-h-[88vh] flex flex-col ${
          isDark
            ? 'bg-[#1e1f23] text-[#e3e2e6] border-white/[0.08]'
            : 'bg-white text-[#191c19] border-black/[0.08]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                isDark ? 'bg-[#244927] text-[#a8f09b]' : 'bg-[#e8f5e9] text-[#2e6c31]'
              }`}
            >
              <LayoutTemplate className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-base leading-tight truncate">
                {t.customTplManageTitle}
              </h3>
              <p
                className={`text-[11px] leading-snug mt-0.5 ${
                  isDark ? 'text-[#8e918f]' : 'text-[#575a56]'
                }`}
              >
                {t.customTplManageDesc}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setTemplatePendingDelete(null);
              onClose();
            }}
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              isDark
                ? 'bg-white/[0.04] hover:bg-white/[0.08] text-[#c4c7c5]'
                : 'bg-black/[0.04] hover:bg-black/[0.08] text-[#575a56]'
            }`}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Inline Template Delete Confirmation */}
        {templatePendingDelete && (
          <div
            className={`p-3.5 rounded-2xl border space-y-2.5 animate-in fade-in ${
              isDark
                ? 'bg-[#371e1d] text-[#ffdad6] border-[#ffb4ab]/25'
                : 'bg-[#fde8e8] text-[#690005] border-[#b3261e]/20'
            }`}
          >
            <div className="space-y-0.5">
              <div className="text-xs font-bold">
                {t.customTplDeleteConfirmTitle} «{templatePendingDelete.name}»
              </div>
              <p
                className={`text-[11px] leading-relaxed ${
                  isDark ? 'text-[#ffdad6]/85' : 'text-[#690005]/85'
                }`}
              >
                {t.customTplDeleteConfirmDesc}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setTemplatePendingDelete(null);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold ${
                  isDark ? 'bg-white/10 hover:bg-white/20' : 'bg-black/5 hover:bg-black/10'
                }`}
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                data-testid="manage-tpl-confirm-delete-btn"
                onClick={() => {
                  playTapSound();
                  triggerHaptic(20);
                  onDeleteTemplate(templatePendingDelete.id);
                  setTemplatePendingDelete(null);
                }}
                className={`px-4 py-1.5 rounded-full text-xs font-bold hover:brightness-105 ${
                  isDark ? 'bg-[#ffb4ab] text-[#690005]' : 'bg-[#b3261e] text-white'
                }`}
              >
                {t.deleteBtn}
              </button>
            </div>
          </div>
        )}

        {/* Reorderable Template List */}
        <div
          ref={listRef}
          data-testid="manage-templates-list"
          className="overflow-y-auto overflow-x-hidden space-y-2 py-1 px-1 -mx-1 select-none"
          style={{ touchAction: draggingTemplateId ? 'none' : 'pan-y' }}
        >
          {templates.map((tpl, index) => {
            const isSelected = tpl.id === selectedTemplateId;
            const isDragging = draggingTemplateId === tpl.id;
            const siblingShiftY =
              !isDragging && draggingTemplateId && dragPreview
                ? computeSiblingShiftY(
                    index,
                    dragPreview.initialIndex,
                    dragPreview.hoverIndex,
                    dragPreview.slots
                  )
                : 0;

            return (
              <div
                key={tpl.id}
                ref={(el) => {
                  rowRefs.current[tpl.id] = el;
                }}
                data-template-id={tpl.id}
                data-testid={`manage-tpl-row-${tpl.id}`}
                data-dragging={isDragging ? 'true' : undefined}
                onPointerDown={(e) => handleRowPointerDown(e, tpl, false)}
                onContextMenu={(e) => e.preventDefault()}
                style={
                  isDragging
                    ? { transform: `translateY(${dragOffsetY}px) scale(1.02)` }
                    : siblingShiftY !== 0
                    ? { transform: `translateY(${siblingShiftY}px)` }
                    : undefined
                }
                className={`p-2 sm:p-3 rounded-2xl flex items-center justify-between gap-1.5 sm:gap-2 border select-none ${
                  isDragging
                    ? `relative z-20 shadow-2xl ${
                        isDark
                          ? 'bg-[#33353a] border-[#a8f09b] ring-2 ring-[#a8f09b]/35'
                          : 'bg-white border-[#2e6c31] ring-2 ring-[#2e6c31]/25'
                      }`
                    : `${draggingTemplateId ? 'transition-transform duration-150 ' : ''}${
                        isSelected
                          ? isDark
                            ? 'bg-[#244927]/55 border-[#a8f09b]/40'
                            : 'bg-[#e8f5e9]/90 border-[#2e6c31]/35'
                          : isDark
                          ? 'bg-[#282a2f] border-white/[0.04]'
                          : 'bg-[#f7f9f5] border-black/[0.06]'
                      }`
                } ${templates.length > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}
              >
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                  {templates.length > 1 && (
                    <button
                      type="button"
                      onPointerDown={(e) => handleRowPointerDown(e, tpl, true)}
                      onKeyDown={(e) => handleGripKeyDown(e, index)}
                      className={`p-0.5 sm:p-1 -ml-0.5 sm:-ml-1 rounded-lg touch-none shrink-0 transition-colors cursor-grab active:cursor-grabbing ${
                        isDragging
                          ? isDark
                            ? 'text-[#a8f09b]'
                            : 'text-[#2e6c31]'
                          : isDark
                          ? 'text-[#8e918f] hover:text-[#c4c7c5]'
                          : 'text-[#747775] hover:text-[#191c19]'
                      }`}
                      title={t.reorderFolderHint}
                      aria-label={`${t.reorderFolderHint}: ${tpl.name}`}
                    >
                      <GripVertical className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setTemplatePendingDelete(null);
                      onSelectTemplate(tpl);
                      onClose();
                    }}
                    className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 text-left rounded-xl focus:outline-none"
                  >
                    <div
                      className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isDark
                          ? 'bg-[#244927] text-[#a8f09b]'
                          : 'bg-[#e8f5e9] text-[#2e6c31]'
                      }`}
                    >
                      {getFolderIconByName(tpl.icon, 'w-4 h-4')}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">{tpl.name}</div>
                      <div
                        className={`text-[10px] truncate ${
                          isDark ? 'text-[#8e918f]' : 'text-[#575a56]'
                        }`}
                      >
                        {t.customTplFieldsCount}: {tpl.fields.length}
                      </div>
                    </div>
                  </button>
                </div>

                <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setTemplatePendingDelete(null);
                      onClose();
                      onEditTemplate(tpl);
                    }}
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-colors ${
                      isDark
                        ? 'bg-[#1e1f23] hover:bg-[#33353a] text-[#c4c7c5]'
                        : 'bg-white hover:bg-[#e2e6df] text-[#404943]'
                    }`}
                    title={t.customTemplateEditBtn}
                    aria-label={`${t.customTemplateEditBtn}: ${tpl.name}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      onDuplicateTemplate(tpl);
                    }}
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-colors ${
                      isDark
                        ? 'bg-[#1e1f23] hover:bg-[#33353a] text-[#c4c7c5]'
                        : 'bg-white hover:bg-[#e2e6df] text-[#404943]'
                    }`}
                    title={t.customTemplateDuplicateBtn}
                    aria-label={`${t.customTemplateDuplicateBtn}: ${tpl.name}`}
                  >
                    <CopyPlus className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setTemplatePendingDelete(null);
                      onClose();
                      onShareTemplate(tpl);
                    }}
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-colors ${
                      isDark
                        ? 'bg-[#1e1f23] hover:bg-[#33353a] text-[#c4c7c5]'
                        : 'bg-white hover:bg-[#e2e6df] text-[#404943]'
                    }`}
                    title={t.customTemplateShareBtn}
                    aria-label={`${t.customTemplateShareBtn}: ${tpl.name}`}
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      if (!shouldPromptDeleteWarning(showWarnings)) {
                        triggerHaptic(20);
                        onDeleteTemplate(tpl.id);
                      } else {
                        setTemplatePendingDelete(tpl);
                      }
                    }}
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-colors ${
                      isDark
                        ? 'bg-[#1e1f23] hover:bg-[#93000a] text-[#c4c7c5] hover:text-[#ffdad6]'
                        : 'bg-white hover:bg-[#fde8e8] text-[#404943] hover:text-[#b3261e]'
                    }`}
                    title={t.customTemplateDeleteBtn}
                    aria-label={`${t.customTemplateDeleteBtn}: ${tpl.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="pt-1 flex gap-2">
          <button
            type="button"
            data-testid="manage-tpl-add-btn"
            onClick={() => {
              playTapSound();
              setTemplatePendingDelete(null);
              onClose();
              onOpenCreateTemplate();
            }}
            className={`flex-1 py-3 px-4 rounded-full font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all active:scale-95 ${
              isDark
                ? 'bg-[#a8f09b] hover:brightness-105 text-[#0b3810]'
                : 'bg-[#2e6c31] hover:bg-[#255928] text-white'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>{t.customTplNewBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
