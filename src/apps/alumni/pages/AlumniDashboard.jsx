import { useEffect, useState } from 'react';
import { useAuth } from '../../../contexts/AuthContext';
import { supabase } from '../../../lib/supabase';
import { Link } from 'react-router-dom';
import { isOnline } from '../../../shared/lib/onlineStatus';

const COLORS = ['from-blue-500 to-indigo-600','from-pink-500 to-rose-600','from-green-500 to-emerald-600','from-orange-500 to-red-500','from-purple-500 to-violet-600','from-teal-500 to-cyan-600'];
const getColor = (id) => COLORS[(id?.charCodeAt(0) || 0) % COLORS.length];
const initials = (name, email) => {
  if (name) return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  return (email || 'U')[0].toUpperCase();
};

function Avatar({ user, size = 'md' }) {
  const sz = size === 'sm' ? 'w-9 h-9 text-xs' : 'w-11 h-11 text-sm';
  const online = isOnline(user?.last_seen);
  return (
    <div className={`${sz} rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden relative ${!user?.avatar_url ? `bg-gradient-to-br ${getColor(user?.id)}` : ''}`}>
      {user?.avatar_url
        ? <img src={user.avatar_url} alt="" className="w-full h-full object-cover" />
        : <span className="text-white font-bold">{initials(user?.full_name, user?.email)}</span>
      }
      <span className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white ${online ? 'bg-green-400' : 'bg-gray-300'}`} />
    </div>
  );
}

function AlumniDashboard() {
  const { profile, user, session } = useAuth();
  // Use session uid as the most reliable source — this is what gets stored in connections.receiver_id
  const me = session?.user?.id || profile?.id || user?.id;
  const name = profile?.full_name || user?.email || 'Alumni';

  const [allUsers, setAllUsers] = useState([]);
  const [connMap, setConnMap] = useState({});
  const [myId, setMyId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState({});
  const [activeTab, setActiveTab] = useState('requests');

  useEffect(() => {
    // Resolve the real auth UUID once on mount
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      const id = s?.user?.id || profile?.id || user?.id;
      setMyId(id);
    });
  }, []);

  useEffect(() => { if (myId) loadData(); }, [myId]);

  const loadData = async () => {
    if (!myId) return;
    setLoading(true);
    try {
      // Load ALL other users regardless of role
      const { data: userData } = await supabase
        .from('users')
        .select('id,full_name,email,role,university,bio,avatar_url,graduation_year,company,position,last_seen')
        .eq('approval_status', 'approved')
        .neq('id', myId)
        .order('full_name');

      const { data: connData, error: connErr } = await supabase
        .from('connections')
        .select('*')
        .or(`requester_id.eq.${myId},receiver_id.eq.${myId}`);

      if (connErr) console.error('connections error:', connErr.message);
      console.log('myId:', myId, 'connections:', connData);

      const map = {};
      (connData || []).forEach(c => {
        const otherId = c.requester_id === myId ? c.receiver_id : c.requester_id;
        map[otherId] = c;
      });

      setAllUsers(userData || []);
      setConnMap(map);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  // Realtime — refresh when any connection involving us changes
  useEffect(() => {
    if (!myId) return;
    const channel = supabase
      .channel('conn_alumni_' + myId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'connections' },
        (payload) => {
          const r = payload.new || payload.old;
          if (r?.receiver_id === myId || r?.requester_id === myId) loadData();
        })
      .subscribe();
    return () => { channel.unsubscribe(); };
  }, [myId]);

  const getStatus = (uid) => {
    const c = connMap[uid];
    if (!c) return 'none';
    if (c.status === 'accepted') return 'connected';
    if (c.status === 'pending' && c.receiver_id === myId) return 'received';
    if (c.status === 'pending' && c.requester_id === myId) return 'sent';
    return 'none';
  };

  const respond = async (connId, status) => {
    setActionLoading(p => ({ ...p, [connId]: true }));
    try {
      const { error } = await supabase.from('connections')
        .update({ status, updated_at: new Date().toISOString() }).eq('id', connId);
      if (error) throw error;
      await loadData();
    } catch (e) { console.error(e); }
    finally { setActionLoading(p => ({ ...p, [connId]: false })); }
  };

  const removeConnection = async (uid) => {
    const conn = connMap[uid];
    if (!conn) return;
    setConnMap(prev => { const n = { ...prev }; delete n[uid]; return n; });
    try {
      await supabase.from('connections').delete().eq('id', conn.id);
    } catch (e) {
      setConnMap(prev => ({ ...prev, [uid]: conn }));
      console.error(e);
    }
  };

  const pendingRequests = allUsers.filter(u => getStatus(u.id) === 'received');
  const connected = allUsers.filter(u => getStatus(u.id) === 'connected');
  const others = allUsers.filter(u => ['none', 'sent'].includes(getStatus(u.id)));

  const stats = [
    { label: 'Total Users', value: allUsers.length, color: 'text-blue-600' },
    { label: 'Connected', value: connected.length, color: 'text-green-600' },
    { label: 'Pending Requests', value: pendingRequests.length, color: 'text-orange-600' },
    { label: 'Profile', value: profile?.bio ? '100%' : '60%', color: 'text-violet-600' },
  ];

  const tabs = [
    { id: 'requests', label: 'Requests', count: pendingRequests.length },
    { id: 'connected', label: 'Connected', count: connected.length },
  ];

  const UserCard = ({ u }) => {
    const status = getStatus(u.id);
    const busy = actionLoading[connMap[u.id]?.id];
    return (
      <div className={`border rounded-xl p-4 transition-colors ${status === 'connected' ? 'border-green-200 bg-green-50/30' : status === 'received' ? 'border-orange-200 bg-orange-50/30' : 'border-gray-200 hover:border-blue-300'}`}>
        <div className="flex items-center gap-3 mb-3">
          <Avatar user={u} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-gray-900 text-sm truncate">{u.full_name || u.email}</p>
            <p className="text-xs text-gray-500 truncate">
              {u.role === 'admin' ? 'Admin' : [u.university, u.graduation_year].filter(Boolean).join(' · ') || 'Student'}
            </p>
          </div>
          <span className={`text-xs font-medium px-2 py-0.5 rounded-full flex-shrink-0 capitalize
            ${u.role === 'admin' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>
            {u.role}
          </span>
        </div>
        {u.bio && <p className="text-xs text-gray-500 mb-3 line-clamp-2">{u.bio}</p>}
        <div className="flex gap-2">
          {status === 'connected' && (
            <div className="flex gap-2">
              <Link to="/chat" className="flex-1 py-1.5 bg-green-600 hover:bg-green-700 text-white text-xs rounded-lg text-center font-medium">
                Message
              </Link>
              <button onClick={() => removeConnection(u.id)}
                className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 text-xs rounded-lg font-medium border border-red-200">
                Remove
              </button>
            </div>
          )}
          {status === 'received' && (
            <>
              <button onClick={() => respond(connMap[u.id]?.id, 'accepted')} disabled={busy}
                className="flex-1 py-1.5 bg-green-600 hover:bg-green-700 text-white text-xs rounded-lg font-medium disabled:opacity-50">
                {busy ? '...' : 'Accept'}
              </button>
              <button onClick={() => respond(connMap[u.id]?.id, 'rejected')} disabled={busy}
                className="flex-1 py-1.5 bg-red-100 hover:bg-red-200 text-red-700 text-xs rounded-lg font-medium disabled:opacity-50">
                Decline
              </button>
            </>
          )}
          {status === 'sent' && (
            <span className="flex-1 py-1.5 text-center text-xs text-orange-600 bg-orange-50 rounded-lg">Request Sent</span>
          )}
          {status === 'none' && (
            <span className="flex-1 py-1.5 text-center text-xs text-gray-400 bg-gray-50 rounded-lg">Not connected</span>
          )}
          <Link to={`/user/${u.id}`}
            className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs rounded-lg font-medium transition-colors flex-shrink-0">
            Profile
          </Link>
        </div>
      </div>
    );
  };

  const currentList = activeTab === 'requests' ? pendingRequests : connected;

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Alumni Dashboard</h1>
          <p className="text-gray-500 text-sm mt-1">Welcome back, {name}</p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          {stats.map(s => (
            <div key={s.label} className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
              <p className={`text-2xl font-bold ${s.color}`}>{loading ? '—' : s.value}</p>
              <p className="text-gray-500 text-sm mt-1">{s.label}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          {[
            { to: '/chat', label: 'Messages', desc: 'Chat with your connections', color: 'bg-blue-100 text-blue-600' },
            { to: '/network', label: 'Network Graph', desc: 'View your connections', color: 'bg-violet-100 text-violet-600' },
          ].map(a => (
            <Link key={a.to} to={a.to} className="bg-white rounded-xl p-5 border border-gray-200 shadow-sm hover:shadow-md transition-shadow flex items-start gap-4">
              <div className={`w-10 h-10 ${a.color} rounded-lg flex items-center justify-center flex-shrink-0`}>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                </svg>
              </div>
              <div>
                <h3 className="font-semibold text-gray-900">{a.label}</h3>
                <p className="text-gray-500 text-sm mt-0.5">{a.desc}</p>
              </div>
            </Link>
          ))}
        </div>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="flex border-b border-gray-200">
            {tabs.map(tab => (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-5 py-4 text-sm font-medium transition-colors ${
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
            {loading ? (
              <div className="flex justify-center py-10">
                <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : currentList.length === 0 ? (
              <p className="text-center text-gray-400 py-10">
                {activeTab === 'requests' ? 'No pending requests.' : 'No connections yet.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {currentList.map(u => <UserCard key={u.id} u={u} />)}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default AlumniDashboard;
