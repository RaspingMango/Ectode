import { RefObject, useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import {
  TemplatePatternToken,
  tokenizeTemplatePattern,
} from '../utils/customTemplates';
import { ThemeMode } from '../utils/theme';

interface TemplatePatternInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  theme?: ThemeMode;
  multiline?: boolean;
  rows?: number;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  testId?: string;
}

function getTokenClass(type: TemplatePatternToken['type'], isDark: boolean): string {
  switch (type) {
    case 'placeholderBracket':
      return isDark
        ? 'text-[#a8f09b] bg-[#a8f09b]/18 rounded-[3px]'
        : 'text-[#2e6c31] bg-[#2e6c31]/14 rounded-[3px]';
    case 'placeholderName':
      return isDark
        ? 'text-[#dcfad4] bg-[#a8f09b]/12 rounded-[2px]'
        : 'text-[#1b5e20] bg-[#2e6c31]/10 rounded-[2px]';
    case 'optionalBracket':
      return isDark
        ? 'text-[#ffdcc2] bg-[#ffdcc2]/16 rounded-[3px]'
        : 'text-[#b45309] bg-[#fef3c7] rounded-[3px]';
    case 'unmatchedBracket':
      return isDark
        ? 'text-[#ffb4ab] bg-[#ffb4ab]/20 rounded-[3px] underline decoration-[#ffb4ab]/70'
        : 'text-[#b3261e] bg-[#fde8e8] rounded-[3px] underline decoration-[#b3261e]/70';
    case 'text':
    default:
      return isDark ? 'text-[#e3e2e6]' : 'text-[#191c19]';
  }
}

export function TemplatePatternInput({
  id,
  value,
  onChange,
  placeholder,
  theme = 'dark',
  multiline = false,
  rows = 3,
  inputRef,
  testId,
}: TemplatePatternInputProps) {
  const isDark = theme === 'dark';
  const overlayRef = useRef<HTMLDivElement>(null);
  const localTextareaRef = useRef<HTMLTextAreaElement>(null);
  const localInputRef = useRef<HTMLInputElement>(null);
  const tokens = useMemo(() => tokenizeTemplatePattern(value), [value]);

  const sharedBoxClass =
    'w-full px-3.5 py-2.5 text-xs font-mono leading-5 tracking-normal border border-transparent';

  const containerClass = `relative isolate w-full rounded-2xl border transition-colors ${
    isDark
      ? 'bg-[#282a2f] border-white/[0.04] focus-within:ring-2 focus-within:ring-[#a8f09b]'
      : 'bg-[#f4f6f2] border-black/[0.06] focus-within:ring-2 focus-within:ring-[#2e6c31]'
  }`;

  const interactiveTextClass = `relative z-0 w-full bg-transparent text-transparent selection:text-transparent focus:outline-none ${
    isDark
      ? 'caret-[#a8f09b] placeholder:text-[#8e918f] selection:bg-[#a8f09b]/30'
      : 'caret-[#2e6c31] placeholder:text-[#6f746d] selection:bg-[#2e6c31]/22'
  }`;

  const emitValue = useCallback(
    (nextValue: string) => {
      if (nextValue !== value) {
        onChange(nextValue);
      }
    },
    [onChange, value]
  );

  const syncScroll = useCallback((target: HTMLTextAreaElement | HTMLInputElement | null) => {
    if (!target || !overlayRef.current) return;
    overlayRef.current.scrollTop = target.scrollTop;
    overlayRef.current.scrollLeft = target.scrollLeft;
  }, []);

  useLayoutEffect(() => {
    const activeControl = multiline
      ? inputRef?.current ?? localTextareaRef.current
      : localInputRef.current;
    syncScroll(activeControl);
  }, [value, multiline, inputRef, syncScroll]);

  const renderedTokens = (
    <>
      {tokens.map((token, idx) => (
        <span key={idx} className={getTokenClass(token.type, isDark)}>
          {token.value}
        </span>
      ))}
      {multiline && value.endsWith('\n') ? ' ' : null}
    </>
  );

  if (multiline) {
    return (
      <div className={containerClass}>
        <textarea
          id={id}
          ref={inputRef ?? localTextareaRef}
          data-testid={testId}
          data-pattern-overlay="true"
          data-pattern-theme={isDark ? 'dark' : 'light'}
          rows={rows}
          value={value}
          onChange={(e) => emitValue(e.target.value)}
          onCompositionUpdate={(e) => emitValue(e.currentTarget.value)}
          onCompositionEnd={(e) => emitValue(e.currentTarget.value)}
          onScroll={(e) => syncScroll(e.currentTarget)}
          placeholder={placeholder}
          spellCheck={false}
          className={`${sharedBoxClass} ${interactiveTextClass} block resize-none overflow-y-auto whitespace-pre-wrap break-words rounded-2xl`}
        />
        <div
          ref={overlayRef}
          aria-hidden="true"
          data-testid={testId ? `${testId}-highlight` : undefined}
          className={`${sharedBoxClass} absolute top-0 right-0 bottom-0 left-0 z-10 overflow-hidden whitespace-pre-wrap break-words pointer-events-none select-none rounded-2xl`}
        >
          {value ? renderedTokens : null}
        </div>
      </div>
    );
  }

  return (
    <div className={containerClass}>
      <input
        id={id}
        ref={localInputRef}
        type="text"
        data-testid={testId}
        data-pattern-overlay="true"
        data-pattern-theme={isDark ? 'dark' : 'light'}
        value={value}
        onChange={(e) => emitValue(e.target.value)}
        onCompositionUpdate={(e) => emitValue(e.currentTarget.value)}
        onCompositionEnd={(e) => emitValue(e.currentTarget.value)}
        onScroll={(e) => syncScroll(e.currentTarget)}
        placeholder={placeholder}
        spellCheck={false}
        className={`${sharedBoxClass} ${interactiveTextClass} block rounded-2xl`}
      />
      <div
        ref={overlayRef}
        aria-hidden="true"
        data-testid={testId ? `${testId}-highlight` : undefined}
        className={`${sharedBoxClass} absolute top-0 right-0 bottom-0 left-0 z-10 overflow-hidden whitespace-pre pointer-events-none select-none rounded-2xl`}
      >
        {value ? renderedTokens : null}
      </div>
    </div>
  );
}
