import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';

const initials = (name, email) => {
  if (name) return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  return (email || 'U')[0].toUpperCase();
};
const COLORS = ['from-blue-500 to-indigo-600','from-pink-500 to-rose-600','from-green-500 to-emerald-600','from-orange-500 to-red-500','from-purple-500 to-violet-600'];
const getColor = (id) => COLORS[(id?.charCodeAt(0) || 0) % COLORS.length];

function Dashboard() {
  const { profile, user, session } = useAuth();
  const me = session?.user?.id || profile?.id || user?.id;
  const displayName = profile?.full_name || user?.email || 'Admin';

  const [counts, setCounts] = useState({ total: '—', students: '—', alumni: '—', pending: '—' });
  const [connRequests, setConnRequests] = useState([]);
  const [connectedUsers, setConnectedUsers] = useState([]);
  const [actionLoading, setActionLoading] = useState({});
  const [activeTab, setActiveTab] = useState('requests');
  const [myId, setMyId] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setMyId(s?.user?.id || profile?.id || user?.id);
    });
    fetchCounts();
  }, []);

  useEffect(() => { if (myId) fetchConnections(); }, [myId]);

  // Realtime for admin connection requests
  useEffect(() => {
    if (!myId) return;
    const channel = supabase
      .channel('admin_conn_' + myId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'connections' },
        (payload) => {
          const r = payload.new || payload.old;
          if (r?.receiver_id === myId || r?.requester_id === myId) fetchConnections();
        })
      .subscribe();
    return () => { channel.unsubscribe(); };
  }, [myId]);

  const fetchCounts = async () => {
    try {
      const [totalRes, studentsRes, alumniRes, pendingRes] = await Promise.all([
        supabase.from('users').select('id', { count: 'exact', head: true }),
        supabase.from('users').select('id', { count: 'exact', head: true }).eq('role', 'student'),
        supabase.from('users').select('id', { count: 'exact', head: true }).eq('role', 'alumni'),
        supabase.from('users').select('id', { count: 'exact', head: true }).eq('approval_status', 'pending'),
      ]);
      setCounts({ total: totalRes.count ?? 0, students: studentsRes.count ?? 0, alumni: alumniRes.count ?? 0, pending: pendingRes.count ?? 0 });
    } catch (err) { console.error(err); }
  };

  const fetchConnections = async () => {
    try {
      const { data: connData } = await supabase
        .from('connections').select('*')
        .or(`requester_id.eq.${myId},receiver_id.eq.${myId}`);

      const pending = (connData || []).filter(c => c.status === 'pending' && c.receiver_id === myId);
      const accepted = (connData || []).filter(c => c.status === 'accepted');

      const allIds = [...new Set([
        ...pending.map(c => c.requester_id),
        ...accepted.map(c => c.requester_id === myId ? c.receiver_id : c.requester_id)
      ])];
      if (allIds.length === 0) { setConnRequests([]); setConnectedUsers([]); return; }

      const { data: users } = await supabase.from('users')
        .select('id,full_name,email,role,avatar_url,university,company').in('id', allIds);
      const userMap = {};
      (users || []).forEach(u => { userMap[u.id] = u; });

      setConnRequests(pending.map(c => ({ ...c, requester: userMap[c.requester_id] })));
      setConnectedUsers(accepted.map(c => {
        const otherId = c.requester_id === myId ? c.receiver_id : c.requester_id;
        return { ...c, other: userMap[otherId] };
      }));
    } catch (e) { console.error(e); }
  };

  const respond = async (connId, status) => {
    setActionLoading(p => ({ ...p, [connId]: true }));
    try {
      await supabase.from('connections').update({ status, updated_at: new Date().toISOString() }).eq('id', connId);
      await fetchConnections();
    } catch (e) { console.error(e); }
    finally { setActionLoading(p => ({ ...p, [connId]: false })); }
  };

  const stats = [
    {
      label: 'Total Users',
      value: counts.total,
      color: 'text-blue-600',
      bg: 'bg-blue-50',
      border: 'border-blue-100',
      icon: (
        <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
        </svg>
      ),
    },
    {
      label: 'Students',
      value: counts.students,
      color: 'text-green-600',
      bg: 'bg-green-50',
      border: 'border-green-100',
      icon: (
        <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l9-5-9-5-9 5 9 5z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z" />
        </svg>
      ),
    },
    {
      label: 'Alumni',
      value: counts.alumni,
      color: 'text-orange-600',
      bg: 'bg-orange-50',
      border: 'border-orange-100',
      icon: (
        <svg className="w-6 h-6 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6v6" />
        </svg>
      ),
    },
    {
      label: 'Pending Approvals',
      value: counts.pending,
      color: 'text-red-600',
      bg: 'bg-red-50',
      border: 'border-red-100',
      icon: (
        <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
  ];

  const quickLinks = [
    { to: '/users', label: 'Manage Users', desc: 'Approve or reject registration requests', color: 'bg-blue-600' },
    { to: '/video', label: 'Video Calls', desc: 'Start a video call with alumni', color: 'bg-green-600' },
    { to: '/network', label: 'Network Graph', desc: 'View the mentorship network', color: 'bg-teal-600' },
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>
          <p className="text-gray-500 mt-1">Welcome back, {displayName}</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {stats.map(({ label, value, color, bg, border, icon }) => (
            <div key={label} className={`bg-white rounded-xl p-5 border ${border} shadow-sm`}>
              <div className={`w-11 h-11 ${bg} rounded-xl flex items-center justify-center mb-4`}>
                {icon}
              </div>
              <p className={`text-3xl font-bold ${color}`}>{value}</p>
              <p className="text-gray-500 text-sm mt-1">{label}</p>
            </div>
          ))}
        </div>

        {/* Quick Links */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          {quickLinks.map(({ to, label, desc, color }) => (
            <Link key={to} to={to}
              className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm hover:shadow-md transition-shadow group">
              <div className={`w-10 h-10 ${color} rounded-lg flex items-center justify-center mb-4`}>
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                </svg>
              </div>
              <h3 className="font-semibold text-gray-900 group-hover:text-blue-600 transition-colors">{label}</h3>
              <p className="text-gray-500 text-sm mt-1">{desc}</p>
            </Link>
          ))}
        </div>

        {/* Connection Requests */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="flex border-b border-gray-200">
            {[
              { id: 'requests', label: 'Connection Requests', count: connRequests.length },
              { id: 'connected', label: 'Connected Users', count: connectedUsers.length },
            ].map(tab => (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-6 py-4 text-sm font-medium transition-colors ${
                  activeTab === tab.id ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50' : 'text-gray-500 hover:text-gray-900'
                }`}>
                {tab.label}
                {tab.count > 0 && (
                  <span className={`px-2 py-0.5 rounded-full text-xs ${activeTab === tab.id ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'}`}>
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="p-6">
            {activeTab === 'requests' ? (
              connRequests.length === 0 ? (
                <p className="text-center text-gray-400 py-8">No pending connection requests.</p>
              ) : (
                <div className="space-y-3">
                  {connRequests.map(req => {
                    const u = req.requester;
                    const busy = actionLoading[req.id];
                    return (
                      <div key={req.id} className="flex items-center gap-4 p-4 bg-orange-50 border border-orange-200 rounded-xl">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden ${!u?.avatar_url ? `bg-gradient-to-br ${getColor(u?.id)}` : ''}`}>
                          {u?.avatar_url ? <img src={u.avatar_url} alt="" className="w-full h-full object-cover" /> : <span className="text-white font-bold text-sm">{initials(u?.full_name, u?.email)}</span>}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-gray-900">{u?.full_name || u?.email}</p>
                          <p className="text-sm text-gray-500 capitalize">{u?.role} · {u?.university || u?.company || ''}</p>
                        </div>
                        <div className="flex gap-2 flex-shrink-0">
                          <button onClick={() => respond(req.id, 'accepted')} disabled={busy}
                            className="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white text-sm rounded-lg disabled:opacity-50">
                            {busy ? '...' : 'Accept'}
                          </button>
                          <button onClick={() => respond(req.id, 'rejected')} disabled={busy}
                            className="px-3 py-1.5 bg-red-100 hover:bg-red-200 text-red-700 text-sm rounded-lg disabled:opacity-50">
                            Decline
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : (
              connectedUsers.length === 0 ? (
                <p className="text-center text-gray-400 py-8">No connected users yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {connectedUsers.map(c => {
                    const u = c.other;
                    return (
                      <div key={c.id} className="flex items-center gap-3 p-3 border border-green-200 bg-green-50/30 rounded-xl">
                        <div className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden ${!u?.avatar_url ? `bg-gradient-to-br ${getColor(u?.id)}` : ''}`}>
                          {u?.avatar_url ? <img src={u.avatar_url} alt="" className="w-full h-full object-cover" /> : <span className="text-white font-bold text-xs">{initials(u?.full_name, u?.email)}</span>}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-gray-900 text-sm truncate">{u?.full_name || u?.email}</p>
                          <p className="text-xs text-gray-500 capitalize">{u?.role}</p>
                        </div>
                        <div className="flex gap-2 flex-shrink-0">
                          <Link to="/chat" className="px-2 py-1 bg-green-600 hover:bg-green-700 text-white text-xs rounded-lg">Chat</Link>
                          <button onClick={async () => {
                            await supabase.from('connections').delete().eq('id', c.id);
                            fetchConnections();
                          }} className="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-600 text-xs rounded-lg border border-red-200">
                            Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
