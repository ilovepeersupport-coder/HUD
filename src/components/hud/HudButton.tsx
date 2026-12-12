'use client';

import {
  forwardRef,
  useCallback,
  type ButtonHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { playSfx, unlockSfx } from '@/lib/sfx';

export interface HudButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children?: ReactNode;
  /** Play hover tick (default true). */
  sfxHover?: boolean;
  /** Override click sound; false disables. */
  sfxClick?: boolean | 'confirm' | 'open' | 'close';
}

/**
 * Shared HUD button that unlocks AudioContext and plays click/hover SFX.
 */
export const HudButton = forwardRef<HTMLButtonElement, HudButtonProps>(function HudButton(
  {
    children,
    sfxHover = true,
    sfxClick = true,
    onClick,
    onMouseEnter,
    onPointerDown,
    type = 'button',
    ...rest
  },
  ref,
) {
  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      unlockSfx();
      onPointerDown?.(event);
    },
    [onPointerDown],
  );

  const handleClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      unlockSfx();
      // Mark so delegated document listener doesn't double-play
      event.currentTarget.dataset.sfxPlayed = '1';
      if (sfxClick === true) playSfx('click');
      else if (sfxClick === 'confirm') playSfx('confirm');
      else if (sfxClick === 'open') playSfx('open');
      else if (sfxClick === 'close') playSfx('close');
      onClick?.(event);
    },
    [onClick, sfxClick],
  );

  const handleEnter = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      if (sfxHover && !rest.disabled) playSfx('hover');
      onMouseEnter?.(event);
    },
    [onMouseEnter, rest.disabled, sfxHover],
  );

  return (
    <button
      ref={ref}
      type={type}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      onMouseEnter={handleEnter}
      {...rest}
    >
      {children}
    </button>
  );
});
