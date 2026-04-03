import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';

function Debug() {
  const [refreshKey, setRefreshKey] = useState(0);

  const handleRefresh = () => {
    setRefreshKey(prev => prev + 1);
  };

  const getStorageData = () => {
    try {
      return {
        registeredUsers: JSON.parse(localStorage.getItem('mentornet_registered_users') || '{}'),
        userPasswords: JSON.parse(localStorage.getItem('mentornet_user_passwords') || '{}'),
        activeSessions: JSON.parse(localStorage.getItem('mentornet_active_sessions') || '{}'),
        pendingRequests: JSON.parse(localStorage.getItem('mentornet_pending_requests') || '[]'),
        sessionUser: JSON.parse(sessionStorage.getItem('mentornet_user') || 'null')
      };
    } catch (error) {
      return { error: error.message };
    }
  };

  const data = getStorageData();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-800 p-6">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white/95 backdrop-blur-sm rounded-2xl shadow-2xl p-8 border border-white/20">
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-3xl font-bold text-gray-800">Debug Information</h1>
            <button
              onClick={handleRefresh}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors duration-200"
            >
              Refresh
            </button>
          </div>

          <div className="space-y-6">
            <div className="bg-gray-50 rounded-lg p-4">
              <h2 className="text-lg font-semibold text-gray-800 mb-3">Demo Admin Account</h2>
              <div className="text-sm text-gray-600">
                <p><strong>Email:</strong> admin@mentornet.com</p>
                <p><strong>Password:</strong> admin123</p>
                <p><strong>Role:</strong> admin</p>
              </div>
            </div>

            <div className="bg-gray-50 rounded-lg p-4">
              <h2 className="text-lg font-semibold text-gray-800 mb-3">Storage Data</h2>
              <pre className="text-xs text-gray-600 overflow-auto max-h-96 bg-white p-3 rounded border">
                {JSON.stringify(data, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Debug;