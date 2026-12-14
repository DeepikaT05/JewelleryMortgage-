/**
 * Returns YYYY-MM-DD (6 days before today IST) as the `min` attribute for <input type="date">
 * when the logged-in user has `restrictBackdate7Days` enabled.
 */
export const getMinAllowedDateForCurrentUser = () => {
  try {
    const raw = localStorage.getItem('currentUser');
    if (!raw) return undefined;
    const user = JSON.parse(raw);
    if (!user?.restrictBackdate7Days) return undefined;
    const istOffsetMs = 5.5 * 60 * 60 * 1000;
    const istNow = new Date(Date.now() + istOffsetMs);
    const todayStr = istNow.toISOString().split('T')[0];
    const [y, m, d] = todayStr.split('-').map(Number);
    const minUtc = Date.UTC(y, m - 1, d) - 6 * 24 * 60 * 60 * 1000;
    return new Date(minUtc).toISOString().split('T')[0];
  } catch {
    return undefined;
  }
};
