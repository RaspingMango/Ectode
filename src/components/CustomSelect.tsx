import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { ThemeMode } from '../utils/theme';
import { playTapSound, triggerHaptic } from '../utils/audio';

export interface CustomSelectOption<T extends string = string> {
  value: T;
  label: string;
}

interface CustomSelectProps<T extends string = string> {
  id?: string;
  value: T;
  options: CustomSelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  ariaLabel?: string;
  theme?: ThemeMode;
  size?: 'sm' | 'md';
  testId?: string;
  className?: string;
}

interface MenuCoords {
  top: number;
  left: number;
  width: number;
  openUpward: boolean;
  maxHeight: number;
}

const MENU_GAP = 6;
const VIEWPORT_PADDING = 10;
const ESTIMATED_OPTION_HEIGHT = 36;

export function CustomSelect<T extends string = string>({
  id,
  value,
  options,
  onChange,
  placeholder,
  ariaLabel,
  theme = 'dark',
  size = 'sm',
  testId,
  className = '',
}: CustomSelectProps<T>) {
  const isDark = theme === 'dark';
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const activeOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const estimatedHeight = Math.min(
      options.length * ESTIMATED_OPTION_HEIGHT + 12,
      260
    );
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_PADDING - MENU_GAP;
    const spaceAbove = rect.top - VIEWPORT_PADDING - MENU_GAP;
    const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
    const maxHeight = Math.max(
      120,
      Math.min(260, openUpward ? spaceAbove : spaceBelow)
    );

    const width = Math.max(rect.width, 160);
    const clampedLeft = Math.min(
      Math.max(VIEWPORT_PADDING, rect.left),
      Math.max(VIEWPORT_PADDING, window.innerWidth - width - VIEWPORT_PADDING)
    );

    const top = openUpward
      ? Math.max(VIEWPORT_PADDING, rect.top - MENU_GAP)
      : rect.bottom + MENU_GAP;

    setCoords({
      top,
      left: clampedLeft,
      width: Math.min(width, window.innerWidth - VIEWPORT_PADDING * 2),
      openUpward,
      maxHeight,
    });
  }, [options.length]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
    setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0);
  }, [isOpen, updatePosition, selectedIndex]);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setIsOpen(false);
    };

    const handleScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      updatePosition();
    };

    const handleResize = () => updatePosition();

    // Capture phase ensures Escape closes only this menu, not parent modals listening on window
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setIsOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        setHighlightedIndex((prev) =>
          options.length === 0 ? -1 : (prev + 1) % options.length
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        setHighlightedIndex((prev) =>
          options.length === 0 ? -1 : (prev - 1 + options.length) % options.length
        );
      } else if (e.key === 'Home') {
        e.preventDefault();
        e.stopPropagation();
        setHighlightedIndex(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        e.stopPropagation();
        setHighlightedIndex(Math.max(0, options.length - 1));
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (highlightedIndex >= 0 && options[highlightedIndex]) {
          e.preventDefault();
          e.stopPropagation();
          playTapSound();
          triggerHaptic(15);
          onChange(options[highlightedIndex].value);
          setIsOpen(false);
          triggerRef.current?.focus();
        }
      } else if (e.key === 'Tab') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, highlightedIndex, onChange, options, updatePosition]);

  const handleToggle = () => {
    playTapSound();
    triggerHaptic(10);
    setIsOpen((prev) => !prev);
  };

  const handleSelect = (nextValue: T) => {
    playTapSound();
    triggerHaptic(15);
    onChange(nextValue);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const sizeClass = size === 'md' ? 'px-4 py-2.5 text-sm' : 'px-3.5 py-2.5 text-xs';
  const menuTextClass = size === 'md' ? 'text-sm' : 'text-xs';

  return (
    <div className={`relative w-full ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        data-testid={testId}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        onClick={handleToggle}
        className={`w-full ${sizeClass} rounded-2xl flex items-center justify-between gap-2 transition-all duration-200 border text-left cursor-pointer outline-none focus:ring-2 ${
          isOpen
            ? isDark
              ? 'bg-[#282a2f] border-[#a8f09b] text-[#e3e2e6] ring-2 ring-[#a8f09b]'
              : 'bg-[#f4f6f2] border-[#2e6c31] text-[#191c19] ring-2 ring-[#2e6c31]'
            : isDark
              ? 'bg-[#282a2f] hover:bg-[#33353a] border-white/[0.04] text-[#e3e2e6] focus:ring-[#a8f09b]'
              : 'bg-[#f4f6f2] hover:bg-[#e8ede5] border-black/[0.06] text-[#191c19] focus:ring-[#2e6c31]'
        }`}
      >
        <span
          className={`truncate ${
            activeOption
              ? 'font-medium'
              : isDark
                ? 'text-[#8e918f]'
                : 'text-[#6f746d]'
          }`}
        >
          {activeOption ? activeOption.label : placeholder || ''}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : 'rotate-0'
          } ${isDark ? 'text-[#8e918f]' : 'text-[#575a56]'}`}
        />
      </button>

      {isOpen &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel}
            data-testid={testId ? `${testId}-listbox` : undefined}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              maxHeight: coords.maxHeight,
              transform: coords.openUpward ? 'translateY(-100%)' : undefined,
            }}
            className={`z-[120] overflow-y-auto rounded-2xl p-1.5 shadow-2xl border space-y-0.5 animate-in fade-in zoom-in-95 duration-150 ${
              isDark
                ? 'bg-[#1e1f23] border-white/[0.08] text-[#e3e2e6]'
                : 'bg-white border-black/[0.08] text-[#191c19]'
            }`}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === highlightedIndex;

              return (
                <button
                  key={`${opt.value}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onClick={() => handleSelect(opt.value)}
                  className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors duration-150 cursor-pointer ${menuTextClass} ${
                    isSelected
                      ? isDark
                        ? 'bg-[#394738] text-[#a8f09b] font-bold'
                        : 'bg-[#e8f5e9] text-[#2e6c31] font-bold'
                      : isHighlighted
                        ? isDark
                          ? 'bg-[#282a2f] text-[#e3e2e6] font-medium'
                          : 'bg-[#f1f4ee] text-[#191c19] font-medium'
                        : isDark
                          ? 'text-[#e3e2e6] hover:bg-[#282a2f] font-medium'
                          : 'text-[#191c19] hover:bg-[#f1f4ee] font-medium'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && (
                    <Check
                      className={`w-4 h-4 shrink-0 ${
                        isDark ? 'text-[#a8f09b]' : 'text-[#2e6c31]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}
