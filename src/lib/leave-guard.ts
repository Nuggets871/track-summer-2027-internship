/**
 * The one place a page with unsaved changes can hold back what would make the
 * person lose them: a navigation, or an action that reloads the page.
 *
 * A page registers a guard while it has something unsaved; code that is about
 * to leave calls `whenLeaving(proceed)` instead of proceeding at once. Without
 * a guard, `proceed` simply runs.
 */
type LeaveGuard = (proceed: () => void) => void;

let current: LeaveGuard | null = null;

export function registerLeaveGuard(guard: LeaveGuard): () => void {
  current = guard;
  return () => {
    if (current === guard) current = null;
  };
}

/** Runs `proceed` now, or once the page holding unsaved changes lets it go. */
export function whenLeaving(proceed: () => void) {
  if (current) current(proceed);
  else proceed();
}
