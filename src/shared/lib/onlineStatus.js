// Returns true if last_seen is within the last 5 minutes
export function isOnline(lastSeen) {
  if (!lastSeen) return false;
  return (Date.now() - new Date(lastSeen).getTime()) < 5 * 60 * 1000;
}

// Returns a status label
export function onlineLabel(lastSeen) {
  if (!lastSeen) return 'Offline';
  const diff = Date.now() - new Date(lastSeen).getTime();
  if (diff < 5 * 60 * 1000) return 'Online';
  if (diff < 60 * 60 * 1000) return `Active ${Math.floor(diff / 60000)}m ago`;
  if (diff < 24 * 60 * 60 * 1000) return `Active ${Math.floor(diff / 3600000)}h ago`;
  return 'Offline';
}
