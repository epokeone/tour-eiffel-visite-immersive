// Wider framing matched to the user's displayed cabin outline (about 146 px high).
export const DEFAULT_FOLLOW_OFFSET = [-5.28, -.256, -2.56];
const STORAGE_KEY = 'eiffel3.lift-follow-camera.v1';

function validOffset(value) {
  return Array.isArray(value) && value.length === 3 && value.every(Number.isFinite)
    && Math.hypot(...value) >= .12 && Math.hypot(...value) <= 150;
}
export function readFollowOffset(storage) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY));
    if (validOffset(saved)) return saved;
  } catch { /* Missing/unavailable storage must not prevent the viewer from opening. */ }
  return [...DEFAULT_FOLLOW_OFFSET];
}
export function writeFollowOffset(storage, offset) {
  if (!validOffset(offset)) return;
  try { storage.setItem(STORAGE_KEY, JSON.stringify(offset)); }
  catch { /* The in-memory framing still works if browser storage is disabled. */ }
}
