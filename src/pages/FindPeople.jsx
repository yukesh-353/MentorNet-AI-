import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { Link } from 'react-router-dom';
import { isOnline } from '../shared/lib/onlineStatus';

const COLORS = ['from-purple-500 to-violet-600','from-teal-500 to-cyan-600','from-blue-500 to-indigo-600','from-orange-500 to-red-500','from-green-500 to-emerald-600','from-pink-500 to-rose-600'];
const getColor = (id) => COLORS[(id?.charCodeAt(0) || 0) % COLORS.length];
const initials = (name, email) => {
  if (name) return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  return (email || 'U')[0].toUpperCase();
};
const roleBadge = (role) => {
  if (role === 'admin') return 'bg-red-100 text-red-700';
  if (role === 'alumni') return 'bg-orange-100 text-orange-700';
  return 'bg-blue-100 text-blue-700';
};

function FindPeople({ onlyUnconnected = false }) {
  const { profile, user } = useAuth();
  const [myId, setMyId] = useState(null);
  const [users, setUsers] = useState([]);
  const [connMap, setConnMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState({});
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      const id = s?.user?.id || profile?.id || user?.id;
      setMyId(id);
    });
  }, []);

  const loadData = useCallback(async () => {
    if (!myId) return;
    setLoading(true);
    try {
      // Get all connections (any status)
      const { data: connData } = await supabase
        .from('connections')
        .select('requester_id, receiver_id')
        .or(`requester_id.eq.${myId},receiver_id.eq.${myId}`);

      const alreadyConnected = new Set(
        (connData || []).map(c => c.requester_id === myId ? c.receiver_id : c.requester_id)
      );

      const { data: userData } = await supabase
        .from('users')
        .select('id,full_name,email,role,company,position,university,bio,avatar_url,last_seen')
        .eq('approval_status', 'approved')
        .neq('id', myId)
        .order('full_name');

      const list = onlyUnconnected
        ? (userData || []).filter(u => !alreadyConnected.has(u.id))
        : (userData || []);

      const map = {};
      (connData || []).forEach(c => {
        const otherId = c.requester_id === myId ? c.receiver_id : c.requester_id;
        map[otherId] = c;
      });

      setUsers(list);
      setConnMap(onlyUnconnected ? {} : map);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, [myId, onlyUnconnected]);

  useEffect(() => { loadData(); }, [loadData]);

  const getStatus = (uid) => {
    const c = connMap[uid];
    if (!c) return 'none';
    if (c.status === 'accepted') return 'connected';
    if (c.status === 'pending' && c.requester_id === myId) return 'sent';
    if (c.status === 'pending' && c.receiver_id === myId) return 'received';
    return 'none';
  };

  const sendRequest = async (targetId) => {
    setConnMap(prev => ({ ...prev, [targetId]: { requester_id: myId, receiver_id: targetId, status: 'pending', id: 'opt_' + targetId } }));
    setActionLoading(p => ({ ...p, [targetId]: true }));
    try {
      const { data, error } = await supabase.from('connections')
        .insert({ requester_id: myId, receiver_id: targetId, status: 'pending' })
        .select().single();
      if (error) {
        setConnMap(prev => { const n = { ...prev }; delete n[targetId]; return n; });
        console.error(error.message);
      } else {
        setConnMap(prev => ({ ...prev, [targetId]: data }));
      }
    } catch (e) { console.error(e); }
    finally { setActionLoading(p => ({ ...p, [targetId]: false })); }
  };

  const cancelRequest = async (targetId) => {
    const conn = connMap[targetId];
    if (!conn) return;
    setConnMap(prev => { const n = { ...prev }; delete n[targetId]; return n; });
    try {
      await supabase.from('connections').delete().eq('id', conn.id);
    } catch (e) {
      setConnMap(prev => ({ ...prev, [targetId]: conn }));
      console.error(e);
    }
  };

  const respond = async (targetId, status) => {
    const conn = connMap[targetId];
    if (!conn) return;
    setActionLoading(p => ({ ...p, [targetId]: true }));
    try {
      await supabase.from('connections').update({ status, updated_at: new Date().toISOString() }).eq('id', conn.id);
      setConnMap(prev => ({ ...prev, [targetId]: { ...conn, status } }));
    } catch (e) { console.error(e); }
    finally { setActionLoading(p => ({ ...p, [targetId]: false })); }
  };

  const removeConnection = async (targetId) => {
    const conn = connMap[targetId];
    if (!conn) return;
    setConnMap(prev => { const n = { ...prev }; delete n[targetId]; return n; });
    try {
      await supabase.from('connections').delete().eq('id', conn.id);
      if (onlyUnconnected) setUsers(prev => prev.filter(u => u.id !== targetId));
    } catch (e) {
      setConnMap(prev => ({ ...prev, [targetId]: conn }));
      console.error(e);
    }
  };

  const filtered = users.filter(u => {
    const matchRole = roleFilter === 'all' || u.role === roleFilter;
    const matchSearch = !search || (u.full_name || u.email || '').toLowerCase().includes(search.toLowerCase())
      || (u.company || '').toLowerCase().includes(search.toLowerCase())
      || (u.university || '').toLowerCase().includes(search.toLowerCase());
    return matchRole && matchSearch;
  });

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Find People</h1>
          <p className="text-gray-500 text-sm mt-1">Connect with students, alumni and admins</p>
        </div>

        {/* Search + filter */}
        <div className="flex gap-3 mb-6">
          <div className="relative flex-1">
            <svg className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search by name, company, university..."
              className="w-full pl-9 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-blue-500" />
          </div>
          <div className="flex gap-2">
            {['all', 'student', 'alumni', 'admin'].map(r => (
              <button key={r} onClick={() => setRoleFilter(r)}
                className={`px-4 py-2.5 rounded-xl text-sm font-medium capitalize transition-colors ${
                  roleFilter === r ? 'bg-blue-600 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:border-blue-300'
                }`}>
                {r}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-gray-400">No people found.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map(u => {
              const status = getStatus(u.id);
              const busy = actionLoading[u.id];
              return (
                <div key={u.id} className={`bg-white border rounded-xl p-4 transition-colors ${
                  status === 'connected' ? 'border-green-200' :
                  status === 'received' ? 'border-orange-200' :
                  'border-gray-200 hover:border-blue-300'
                }`}>
                  <div className="flex items-center gap-3 mb-3">
                    <div className={`w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden relative ${!u.avatar_url ? `bg-gradient-to-br ${getColor(u.id)}` : ''}`}>
                      {u.avatar_url
                        ? <img src={u.avatar_url} alt="" className="w-full h-full object-cover" />
                        : <span className="text-white font-bold text-sm">{initials(u.full_name, u.email)}</span>
                      }
                      <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${isOnline(u.last_seen) ? 'bg-green-400' : 'bg-gray-300'}`} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-gray-900 truncate">{u.full_name || u.email}</p>
                      <p className="text-xs text-gray-500 truncate">
                        {[u.position, u.company].filter(Boolean).join(' · ') || u.university || '—'}
                      </p>
                    </div>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full capitalize flex-shrink-0 ${roleBadge(u.role)}`}>
                      {u.role}
                    </span>
                  </div>

                  {u.bio && <p className="text-xs text-gray-500 mb-3 line-clamp-2">{u.bio}</p>}

                  <div className="flex gap-2 flex-wrap">
                    {status === 'none' && (
                      <button onClick={() => sendRequest(u.id)} disabled={busy}
                        className="flex-1 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded-lg font-medium disabled:opacity-50">
                        {busy ? 'Sending...' : 'Connect'}
                      </button>
                    )}
                    {status === 'sent' && (
                      <button onClick={() => cancelRequest(u.id)} disabled={busy}
                        className="flex-1 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-700 text-sm rounded-lg font-medium border border-orange-200">
                        {busy ? '...' : '✓ Request Sent — Cancel'}
                      </button>
                    )}
                    {status === 'connected' && (
                      <>
                        <Link to="/chat" className="flex-1 py-1.5 bg-green-600 hover:bg-green-700 text-white text-sm rounded-lg font-medium text-center">
                          Message
                        </Link>
                        <button onClick={() => removeConnection(u.id)}
                          className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 text-sm rounded-lg font-medium border border-red-200">
                          Remove
                        </button>
                      </>
                    )}
                    {status === 'received' && (
                      <>
                        <button onClick={() => respond(u.id, 'accepted')} disabled={busy}
                          className="flex-1 py-1.5 bg-green-600 hover:bg-green-700 text-white text-sm rounded-lg font-medium disabled:opacity-50">
                          {busy ? '...' : 'Accept'}
                        </button>
                        <button onClick={() => respond(u.id, 'rejected')} disabled={busy}
                          className="flex-1 py-1.5 bg-red-100 hover:bg-red-200 text-red-700 text-sm rounded-lg font-medium disabled:opacity-50">
                          Decline
                        </button>
                      </>
                    )}
                    <Link to={`/user/${u.id}`}
                      className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm rounded-lg font-medium transition-colors">
                      Profile
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default FindPeople;
