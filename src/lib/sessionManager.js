// Session Manager for Multi-Tab Isolation
// Each tab gets a unique session ID that isolates all state

const SESSION_ID_KEY = 'mentornet_tab_session_id';
const SESSION_DATA_PREFIX = 'mentornet_session_data_';

// Safety check for sessionStorage availability
const isStorageAvailable = () => {
  try {
    const test = '__storage_test__';
    sessionStorage.setItem(test, test);
    sessionStorage.removeItem(test);
    return true;
  } catch (e) {
    return false;
  }
};

const getSessionIdFallback = () => {
  if (!isStorageAvailable()) {
    return `fallback_tab_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
  return null;
};

export const sessionManager = {
  // Get or create a unique session ID for this tab
  getSessionId() {
    if (!isStorageAvailable()) {
      return getSessionIdFallback();
    }
    
    let sessionId = sessionStorage.getItem(SESSION_ID_KEY);
    
    if (!sessionId) {
      sessionId = `tab_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      sessionStorage.setItem(SESSION_ID_KEY, sessionId);
    }
    
    return sessionId;
  },

  // Store data specific to this tab's session
  setSessionData(key, value) {
    if (!isStorageAvailable()) return;
    try {
      const sessionId = this.getSessionId();
      const storageKey = `${SESSION_DATA_PREFIX}${sessionId}_${key}`;
      sessionStorage.setItem(storageKey, JSON.stringify(value));
    } catch (e) {
      console.warn('Failed to store session data:', e);
    }
  },

  // Get data specific to this tab's session
  getSessionData(key) {
    if (!isStorageAvailable()) return null;
    try {
      const sessionId = this.getSessionId();
      const storageKey = `${SESSION_DATA_PREFIX}${sessionId}_${key}`;
      const data = sessionStorage.getItem(storageKey);
      return data ? JSON.parse(data) : null;
    } catch (e) {
      return null;
    }
  },

  // Remove data for this tab's session
  removeSessionData(key) {
    if (!isStorageAvailable()) return;
    try {
      const sessionId = this.getSessionId();
      const storageKey = `${SESSION_DATA_PREFIX}${sessionId}_${key}`;
      sessionStorage.removeItem(storageKey);
    } catch (e) {
      // Ignore
    }
  },

  // Clear all session data for this tab
  clearSession() {
    if (!isStorageAvailable()) return;
    try {
      const sessionId = this.getSessionId();
      const keysToRemove = [];
      
      for (let i = 0; i < sessionStorage.length; i++) {
        const key = sessionStorage.key(i);
        if (key && key.includes(`${SESSION_DATA_PREFIX}${sessionId}`)) {
          keysToRemove.push(key);
        }
      }
      
      keysToRemove.forEach(key => sessionStorage.removeItem(key));
    } catch (e) {
      // Ignore
    }
  },

  // Get unique storage key for portal-specific data
  getPortalStorageKey(portalType) {
    const sessionId = this.getSessionId();
    return `mentornet_${portalType}_auth_${sessionId}`;
  }
};

// React hook for using session-isolated state
export function createSessionState(initialValue) {
  const sessionId = sessionManager.getSessionId();
  const stateKey = `state_${sessionId}`;
  
  let currentValue = initialValue;
  
  return {
    get: () => {
      const stored = sessionStorage.getItem(stateKey);
      return stored ? JSON.parse(stored) : currentValue;
    },
    set: (value) => {
      currentValue = value;
      sessionStorage.setItem(stateKey, JSON.stringify(value));
    },
    subscribe: (callback) => {
      const handler = (e) => {
        if (e.key === stateKey) {
          callback(JSON.parse(e.newValue));
        }
      };
      window.addEventListener('storage', handler);
      return () => window.removeEventListener('storage', handler);
    }
  };
}

export default sessionManager;