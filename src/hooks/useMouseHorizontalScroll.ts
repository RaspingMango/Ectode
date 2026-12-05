import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { computeDragScrollStep, computeHorizontalWheelScroll } from '../utils/horizontalScroll';

export function useMouseHorizontalScroll<T extends HTMLElement = HTMLDivElement>() {
  const containerRef = useRef<T | null>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const suppressClickUntilRef = useRef(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateOverflow = () => {
      setIsOverflowing(el.scrollWidth > el.clientWidth + 1);
    };

    updateOverflow();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateOverflow) : null;
    resizeObserver?.observe(el);

    const mutationObserver =
      typeof MutationObserver !== 'undefined' ? new MutationObserver(updateOverflow) : null;
    mutationObserver?.observe(el, { childList: true, subtree: true, characterData: true });

    window.addEventListener('resize', updateOverflow);

    const handleWheel = (e: WheelEvent) => {
      const result = computeHorizontalWheelScroll({
        scrollLeft: el.scrollLeft,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        deltaX: e.deltaX,
        deltaY: e.deltaY,
        deltaMode: e.deltaMode,
      });

      if (result.consume) {
        e.preventDefault();
        el.scrollLeft = result.nextScrollLeft;
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      window.removeEventListener('resize', updateOverflow);
      el.removeEventListener('wheel', handleWheel);
    };
  }, []);

  const handleMouseDown = (e: React.MouseEvent<T>) => {
    if (e.button !== 0) return;
    const el = containerRef.current;
    if (!el || el.scrollWidth <= el.clientWidth + 1) return;

    const startX = e.clientX;
    const startScrollLeft = el.scrollLeft;
    let moved = false;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const step = computeDragScrollStep(startScrollLeft, startX, moveEvent.clientX);
      if (step.moved) {
        if (!moved) {
          moved = true;
          setIsDragging(true);
        }
        el.scrollLeft = step.nextScrollLeft;
        moveEvent.preventDefault();
      }
    };

    const handleMouseUp = () => {
      if (moved) {
        suppressClickUntilRef.current = performance.now() + 150;
      }
      setIsDragging(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('blur', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('blur', handleMouseUp);
  };

  const handleClickCapture = (e: React.MouseEvent<T>) => {
    if (performance.now() < suppressClickUntilRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const dragClassName = isDragging
    ? 'cursor-grabbing select-none [&_*]:cursor-grabbing'
    : isOverflowing
      ? 'cursor-grab select-none'
      : '';

  return {
    containerRef,
    isOverflowing,
    isDragging,
    dragClassName,
    scrollHandlers: {
      onMouseDown: handleMouseDown,
      onClickCapture: handleClickCapture,
    },
  };
}
