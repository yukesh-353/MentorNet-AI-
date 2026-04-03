import { Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SharedSidebar from '../../shared/components/SharedSidebar';
import AlumniDashboard from './pages/AlumniDashboard';
import Chat from '../../pages/Chat';
import Profile from '../../pages/Profile';
import FindPeople from '../../pages/FindPeople';
import VideoCall from '../../pages/VideoCall';
import NetworkGraph from '../../pages/NetworkGraph';
import UserProfile from '../../pages/UserProfile';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';

const menuItems = [
  { path: '/', name: 'Dashboard', roles: ['alumni'], icon: <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg> },
  { path: '/mentors', name: 'Find People', roles: ['alumni'], icon: <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" /></svg> },
  { path: '/chat', name: 'Messages', roles: ['alumni'], icon: <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg> },
  { path: '/video', name: 'Video Call', roles: ['alumni'], icon: <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.069A1 1 0 0121 8.82v6.36a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg> },
  { path: '/network', name: 'Network Graph', roles: ['alumni'], icon: <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 10l-2 1m0 0l-2-1m2 1v2.5M20 7l-2 1m2-1l-2-1m2 1v2.5M14 4l-2-1-2 1M4 7l2-1M4 7l2 1M4 7v2.5M12 21l-2-1m2 1l2-1m-2 1v-2.5M6 18l-2-1v-2.5M18 18l2-1v-2.5" /></svg> },
];

const Placeholder = ({ title }) => (
  <div className="min-h-screen bg-gray-50 p-6">
    <div className="max-w-4xl mx-auto bg-white rounded-xl border border-gray-200 p-8 text-center">
      <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
      <p className="text-gray-500 mt-2">Coming soon</p>
    </div>
  </div>
);

function AlumniApp() {
  const { profile, user } = useAuth();
  const navigate = useNavigate();
  const [incomingCall, setIncomingCall] = useState(null);
  const [myId, setMyId] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setMyId(s?.user?.id || profile?.id || user?.id);
    });
  }, []);

  useEffect(() => {
    if (!myId) return;

    // Poll for incoming calls every 3s
    const check = async () => {
      const { data } = await supabase
        .from('video_calls').select('*')
        .eq('callee_id', myId).eq('status', 'ringing')
        .order('created_at', { ascending: false }).limit(1);
      if (data?.length > 0) {
        const call = data[0];
        const { data: caller } = await supabase.from('users')
          .select('id,full_name,email,role,avatar_url').eq('id', call.caller_id).single();
        setIncomingCall({ ...call, callerUser: caller });
      } else {
        setIncomingCall(null);
      }
    };
    check();
    const interval = setInterval(check, 3000);

    const ch = supabase.channel('alumni_global_calls_' + myId)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'video_calls', filter: `callee_id=eq.${myId}` },
        async (p) => {
          const { data: caller } = await supabase.from('users')
            .select('id,full_name,email,role,avatar_url').eq('id', p.new.caller_id).single();
          setIncomingCall({ ...p.new, callerUser: caller });
        })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'video_calls' },
        (p) => { if (['ended','rejected'].includes(p.new.status)) setIncomingCall(null); })
      .subscribe();

    return () => { clearInterval(interval); ch.unsubscribe(); };
  }, [myId]);

  const acceptCall = () => {
    navigate('/video');
    setIncomingCall(null);
  };

  const rejectCall = async () => {
    if (incomingCall) {
      await supabase.from('video_calls').update({ status: 'rejected' }).eq('room_id', incomingCall.room_id);
    }
    setIncomingCall(null);
  };

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      {/* Global incoming call banner */}
      {incomingCall && (
        <div className="fixed top-4 right-4 z-50 bg-gray-900 border border-gray-700 rounded-2xl p-4 shadow-2xl flex items-center gap-4 min-w-72">
          <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-violet-600 rounded-full flex items-center justify-center flex-shrink-0 animate-pulse text-white font-bold">
            {(incomingCall.callerUser?.full_name || incomingCall.callerUser?.email || 'U')[0].toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-white font-semibold text-sm truncate">{incomingCall.callerUser?.full_name || incomingCall.callerUser?.email}</p>
            <p className="text-green-400 text-xs animate-pulse">📹 Incoming video call</p>
          </div>
          <div className="flex gap-2 flex-shrink-0">
            <button onClick={rejectCall}
              className="w-10 h-10 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center transition-colors">
              <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1-9.4 0-17-7.6-17-17 0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1L6.6 10.8z"/>
              </svg>
            </button>
            <button onClick={acceptCall}
              className="w-10 h-10 bg-green-500 hover:bg-green-600 rounded-full flex items-center justify-center transition-colors">
              <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/>
              </svg>
            </button>
          </div>
        </div>
      )}

      <SharedSidebar menuItems={menuItems} />
      <div className="flex-1 overflow-auto">
        <Routes>
          <Route path="/" element={<AlumniDashboard />} />
          <Route path="/mentors" element={<FindPeople onlyUnconnected={true} />} />
          <Route path="/chat" element={<Chat />} />
          <Route path="/video" element={<VideoCall />} />
          <Route path="/network" element={<NetworkGraph />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/user/:id" element={<UserProfile />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </div>
  );
}

export default AlumniApp;
