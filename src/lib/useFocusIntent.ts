import { useEffect } from 'react';
import { takeIntent } from './persist';

/** Focuses the element with `fieldId` when the screen was opened by a "focus search" quick action. */
export function useFocusIntent(menuId: string, fieldId: string) {
  useEffect(() => {
    if (takeIntent(menuId) !== 'focus-search') return;
    const el = document.getElementById(fieldId) as HTMLInputElement | null;
    if (el && !el.disabled) { el.focus(); el.scrollIntoView({ block: 'center' }); }
  }, [menuId, fieldId]);
}
