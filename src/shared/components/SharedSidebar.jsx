import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

function SharedSidebar({ menuItems = [] }) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, profile, logout } = useAuth();

  const displayName = profile?.full_name || user?.email || 'User';
  const role = profile?.role || 'student';

  const portalLabel = role === 'alumni' ? 'Alumni Portal' : 'Student Portal';

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  // Filter menu items by role
  const filtered = menuItems.filter(item =>
    !item.roles || item.roles.includes(role)
  );

  return (
    <div className={`flex-shrink-0 h-screen bg-gray-900 border-r border-gray-800 flex flex-col transition-all duration-300 ${isCollapsed ? 'w-16' : 'w-64'}`}>
      {/* Header */}
      <div className="p-4 border-b border-gray-800 flex items-center justify-between">
        {!isCollapsed && (
          <div>
            <h2 className="text-white font-bold text-base">MentorNet AI</h2>
            <p className="text-gray-400 text-xs">{portalLabel}</p>
          </div>
        )}
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="p-1.5 rounded-lg hover:bg-gray-800 text-gray-400 hover:text-white transition-colors ml-auto"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            {isCollapsed
              ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
              : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
            }
          </svg>
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {filtered.map(item => {
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              title={isCollapsed ? item.name : undefined}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                isActive
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800'
              } ${isCollapsed ? 'justify-center' : ''}`}
            >
              {item.icon}
              {!isCollapsed && <span>{item.name}</span>}
            </Link>
          );
        })}
      </nav>

      {/* User + Logout */}
      <div className="p-3 border-t border-gray-800">
        {!isCollapsed && (
          <button
            onClick={() => navigate('/profile')}
            className="w-full flex items-center gap-3 px-3 py-2 mb-2 rounded-xl hover:bg-gray-800 transition-colors text-left"
          >
            <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden bg-blue-600">
              {profile?.avatar_url
                ? <img src={profile.avatar_url} alt="avatar" className="w-full h-full object-cover" />
                : <span className="text-white text-sm font-bold">{displayName.charAt(0).toUpperCase()}</span>
              }
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-white text-sm font-medium truncate">{displayName}</p>
              <p className="text-gray-400 text-xs capitalize">{role}</p>
            </div>
            <svg className="w-4 h-4 text-gray-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        )}
        {isCollapsed && (
          <button
            onClick={() => navigate('/profile')}
            title="My Profile"
            className="w-full flex justify-center px-3 py-2 mb-2 rounded-xl hover:bg-gray-800 transition-colors"
          >
            <div className="w-8 h-8 rounded-full flex items-center justify-center overflow-hidden bg-blue-600">
              {profile?.avatar_url
                ? <img src={profile.avatar_url} alt="avatar" className="w-full h-full object-cover" />
                : <span className="text-white text-sm font-bold">{displayName.charAt(0).toUpperCase()}</span>
              }
            </div>
          </button>
        )}
        <button
          onClick={handleLogout}
          title={isCollapsed ? 'Sign Out' : undefined}
          className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors text-sm ${isCollapsed ? 'justify-center' : ''}`}
        >
          <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
          </svg>
          {!isCollapsed && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );
}

export default SharedSidebar;
