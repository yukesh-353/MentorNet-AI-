import { useEffect, useState } from 'react';
import { useAuth } from '../../../contexts/AuthContext';
import { supabase } from '../../../lib/supabase';
import { Link } from 'react-router-dom';
import { isOnline } from '../../../shared/lib/onlineStatus';

const COLORS = ['from-purple-500 to-violet-600','from-teal-500 to-cyan-600','from-blue-500 to-indigo-600','from-orange-500 to-red-500','from-green-500 to-emerald-600','from-pink-500 to-rose-600'];
const getColor = (id) => COLORS[(id?.charCodeAt(0) || 0) % COLORS.length];
const initials = (name, email) => {
  if (name) return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  return (email || 'U')[0].toUpperCase();
};

function StudentDashboard() {
  const { profile, user, session } = useAuth();
  const me = session?.user?.id || profile?.id || user?.id;
  const name = profile?.full_name || user?.email || 'Student';

  const [alumni, setAlumni] = useState([]);
  const [connections, setConnections] = useState({});
  const [stats, setStats] = useState({ connected: 0, pending: 0, totalAlumni: 0 });
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState({});
  const [myId, setMyId] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setMyId(s?.user?.id || profile?.id || user?.id);
    });
  }, []);

  useEffect(() => { if (myId) loadData(); }, [myId]);

  const loadData = async () => {
    setLoading(true);
    try {
      // Load ALL other users (student, alumni, admin)
      const { data: alumniData } = await supabase
        .from('users')
        .select('id,full_name,email,role,company,position,university,bio,avatar_url,last_seen')
        .in('role', ['student', 'alumni', 'admin'])
        .eq('approval_status', 'approved')
        .neq('id', myId)
        .order('full_name');

      // Load my connections
      const { data: connData } = await supabase
        .from('connections')
        .select('*')
        .or(`requester_id.eq.${myId},receiver_id.eq.${myId}`);

      // Build connection map: other_user_id -> connection
      const connMap = {};
      (connData || []).forEach(c => {
        const otherId = c.requester_id === myId ? c.receiver_id : c.requester_id;
        connMap[otherId] = c;
      });

      const accepted = Object.values(connMap).filter(c => c.status === 'accepted').length;
      const pending = Object.values(connMap).filter(c => c.status === 'pending' && c.requester_id === myId).length;

      setAlumni(alumniData || []);
      setConnections(connMap);
      setStats({ connected: accepted, pending, totalAlumni: (alumniData || []).length });
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const sendRequest = async (targetId) => {
    // Optimistic update — show "Request Sent" immediately
    setConnections(prev => ({
      ...prev,
      [targetId]: { requester_id: myId, receiver_id: targetId, status: 'pending', id: 'optimistic_' + targetId }
    }));
    setActionLoading(p => ({ ...p, [targetId]: true }));
    try {
      const { data, error } = await supabase.from('connections').insert({
        requester_id: myId, receiver_id: targetId, status: 'pending'
      }).select().single();
      if (error) {
        // Revert optimistic update on error
        setConnections(prev => { const n = { ...prev }; delete n[targetId]; return n; });
        console.error('Connect error:', error.message);
        return;
      }
      // Replace optimistic with real data
      setConnections(prev => ({ ...prev, [targetId]: data }));
      // Update stats
      setStats(prev => ({ ...prev, pending: prev.pending + 1 }));
    } catch (e) {
      setConnections(prev => { const n = { ...prev }; delete n[targetId]; return n; });
      console.error(e);
    } finally { setActionLoading(p => ({ ...p, [targetId]: false })); }
  };

  const cancelRequest = async (targetId) => {
    const conn = connections[targetId];
    if (!conn) return;
    // Optimistic update
    setConnections(prev => { const n = { ...prev }; delete n[targetId]; return n; });
    setStats(prev => ({ ...prev, pending: Math.max(0, prev.pending - 1) }));
    try {
      await supabase.from('connections').delete().eq('id', conn.id);
    } catch (e) {
      // Revert
      setConnections(prev => ({ ...prev, [targetId]: conn }));
      console.error(e);
    }
  };

  const respondRequest = async (targetId, status) => {
    const conn = connections[targetId];
    if (!conn) return;
    setActionLoading(p => ({ ...p, [targetId]: true }));
    try {
      const { error } = await supabase.from('connections')
        .update({ status, updated_at: new Date().toISOString() }).eq('id', conn.id);
      if (error) throw error;
      setConnections(prev => ({ ...prev, [targetId]: { ...conn, status } }));
      if (status === 'accepted') setStats(prev => ({ ...prev, connected: prev.connected + 1 }));
    } catch (e) { console.error(e); }
    finally { setActionLoading(p => ({ ...p, [targetId]: false })); }
  };

  const removeConnection = async (targetId) => {
    const conn = connections[targetId];
    if (!conn) return;
    setConnections(prev => { const n = { ...prev }; delete n[targetId]; return n; });
    setStats(prev => ({ ...prev, connected: Math.max(0, prev.connected - 1) }));
    try {
      await supabase.from('connections').delete().eq('id', conn.id);
    } catch (e) {
      setConnections(prev => ({ ...prev, [targetId]: conn }));
      console.error(e);
    }
  };

  const getConnStatus = (alumniId) => {
    const c = connections[alumniId];
    if (!c) return 'none';
    if (c.status === 'accepted') return 'connected';
    if (c.status === 'pending' && c.requester_id === myId) return 'sent';
    if (c.status === 'pending' && c.receiver_id === myId) return 'received';
    return 'none';
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Student Dashboard</h1>
          <p className="text-gray-500 text-sm mt-1">Welcome back, {name}</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          {[
            { label: 'People Available', value: loading ? '—' : stats.totalAlumni, color: 'text-blue-600' },
            { label: 'Connected', value: loading ? '—' : stats.connected, color: 'text-green-600' },
            { label: 'Requests Sent', value: loading ? '—' : stats.pending, color: 'text-violet-600' },
            { label: 'Requests Received', value: loading ? '—' : Object.values(connections).filter(c => c.status === 'pending' && c.receiver_id === myId).length, color: 'text-orange-600' },
          ].map(s => (
            <div key={s.label} className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
              <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
              <p className="text-gray-500 text-sm mt-1">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          {[
            { to: '/skill-gap', label: 'Skill Gap Analysis', desc: 'Identify your strengths', color: 'bg-violet-100 text-violet-600' },
            { to: '/chatbot', label: 'AI Career Chatbot', desc: '24/7 career assistance', color: 'bg-cyan-100 text-cyan-600' },
          ].map(a => (
            <Link key={a.to} to={a.to} className="bg-white rounded-xl p-5 border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
              <div className={`w-10 h-10 ${a.color} rounded-lg flex items-center justify-center mb-3`}>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                </svg>
              </div>
              <h3 className="font-semibold text-gray-900">{a.label}</h3>
              <p className="text-gray-500 text-sm mt-1">{a.desc}</p>
            </Link>
          ))}
        </div>

        {/* Alumni list */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
          <h2 className="text-lg font-bold text-gray-900 mb-4">
            People on MentorNet
            {!loading && <span className="ml-2 text-sm font-normal text-gray-400">({alumni.length})</span>}
          </h2>

          {loading ? (
            <div className="flex justify-center py-10">
              <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : alumni.length === 0 ? (
            <p className="text-center text-gray-400 py-10">No alumni registered yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {alumni.map(a => {
                const status = getConnStatus(a.id);
                const busy = actionLoading[a.id];
                return (
                  <div key={a.id} className={`border rounded-xl p-4 transition-colors ${status === 'connected' ? 'border-green-200 bg-green-50/30' : status === 'sent' ? 'border-orange-200 bg-orange-50/20' : 'border-gray-200 hover:border-blue-300'}`}>
                    <div className="flex items-center gap-3 mb-3">
                      <div className={`w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden relative ${!a.avatar_url ? `bg-gradient-to-br ${getColor(a.id)}` : ''}`}>
                        {a.avatar_url
                          ? <img src={a.avatar_url} alt="" className="w-full h-full object-cover" />
                          : <span className="text-white font-bold text-sm">{initials(a.full_name, a.email)}</span>
                        }
                        <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${isOnline(a.last_seen) ? 'bg-green-400' : 'bg-gray-300'}`} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-gray-900 truncate">{a.full_name || a.email}</p>
                        <p className="text-sm text-gray-500 truncate">
                          {[a.position, a.company].filter(Boolean).join(' · ') || a.university || a.role}
                        </p>
                      </div>
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full flex-shrink-0 capitalize
                        ${a.role === 'admin' ? 'bg-red-100 text-red-700' : a.role === 'alumni' ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700'}`}>
                        {a.role}
                      </span>
                      {status === 'connected' && (
                        <span className="text-xs font-medium text-green-600 bg-green-50 px-2 py-0.5 rounded-full flex-shrink-0">Connected</span>
                      )}
                      {status === 'sent' && (
                        <span className="text-xs font-medium text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full flex-shrink-0">Pending</span>
                      )}
                    </div>

                    {a.bio && <p className="text-xs text-gray-500 mb-3 line-clamp-2">{a.bio}</p>}

                    <div className="flex gap-2 flex-wrap">
                      {status === 'none' && (
                        <button onClick={() => sendRequest(a.id)} disabled={actionLoading[a.id]}
                          className="flex-1 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm rounded-lg transition-colors font-medium">
                          {actionLoading[a.id] ? 'Sending...' : 'Connect'}
                        </button>
                      )}
                      {status === 'sent' && (
                        <button onClick={() => cancelRequest(a.id)} disabled={actionLoading[a.id]}
                          className="flex-1 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-700 text-sm rounded-lg transition-colors font-medium border border-orange-200">
                          {actionLoading[a.id] ? '...' : '✓ Request Sent — Cancel'}
                        </button>
                      )}
                      {status === 'connected' && (
                        <>
                          <Link to="/chat" className="flex-1 py-1.5 bg-green-600 hover:bg-green-700 text-white text-sm rounded-lg transition-colors text-center font-medium">
                            Message
                          </Link>
                          <button onClick={() => removeConnection(a.id)}
                            className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 text-sm rounded-lg font-medium border border-red-200">
                            Remove
                          </button>
                        </>
                      )}
                      {status === 'received' && (
                        <>
                          <button onClick={() => respondRequest(a.id, 'accepted')} disabled={actionLoading[a.id]}
                            className="flex-1 py-1.5 bg-green-600 hover:bg-green-700 text-white text-sm rounded-lg font-medium disabled:opacity-50">
                            {actionLoading[a.id] ? '...' : 'Accept'}
                          </button>
                          <button onClick={() => respondRequest(a.id, 'rejected')} disabled={actionLoading[a.id]}
                            className="flex-1 py-1.5 bg-red-100 hover:bg-red-200 text-red-700 text-sm rounded-lg font-medium disabled:opacity-50">
                            Decline
                          </button>
                        </>
                      )}
                      <Link to={`/user/${a.id}`}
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
    </div>
  );
}

export default StudentDashboard;
