import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { Link } from 'react-router-dom';

const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] };
const fmt = (s) => `${Math.floor(s/60).toString().padStart(2,'0')}:${(s%60).toString().padStart(2,'0')}`;
const ini = (name, email) => {
  if (name) return name.split(' ').map(n=>n[0]).join('').toUpperCase().slice(0,2);
  return (email||'U')[0].toUpperCase();
};

export default function VideoCall() {
  const { profile, user } = useAuth();
  const [myId, setMyId] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [phase, setPhase] = useState('idle'); // idle|preview|calling|active
  const [remote, setRemote] = useState(null);
  const [incoming, setIncoming] = useState(null);
  const [camOn, setCamOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [secs, setSecs] = useState(0);
  const [err, setErr] = useState('');

  const localVid = useRef(null);
  const remoteVid = useRef(null);
  const pc = useRef(null);
  const localStream = useRef(null);
  const roomId = useRef(null);
  const pendingContact = useRef(null);
  const timerRef = useRef(null);

  // Attach stream to video element reliably
  const attachLocal = useCallback(() => {
    if (localVid.current && localStream.current) {
      localVid.current.srcObject = localStream.current;
    }
  }, []);

  useEffect(() => { attachLocal(); }, [phase, attachLocal]);

  // Timer
  useEffect(() => {
    if (phase === 'active') {
      timerRef.current = setInterval(() => setSecs(s => s+1), 1000);
    } else { clearInterval(timerRef.current); setSecs(0); }
    return () => clearInterval(timerRef.current);
  }, [phase]);

  // Get auth ID
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setMyId(s?.user?.id || profile?.id || user?.id);
    });
  }, []);

  // Load only connected users (accepted connections)
  useEffect(() => {
    if (!myId) return;
    (async () => {
      // Get accepted connections
      const { data: connData } = await supabase
        .from('connections')
        .select('requester_id, receiver_id')
        .eq('status', 'accepted')
        .or(`requester_id.eq.${myId},receiver_id.eq.${myId}`);

      if (!connData || connData.length === 0) { setContacts([]); return; }

      const connectedIds = connData.map(c =>
        c.requester_id === myId ? c.receiver_id : c.requester_id
      );

      const { data } = await supabase.from('users')
        .select('id,full_name,email,role,avatar_url')
        .in('id', connectedIds)
        .in('role', ['alumni', 'admin'])
        .order('full_name');
      setContacts(data || []);
    })();
  }, [myId]);

  // Poll for incoming calls every 2s
  useEffect(() => {
    if (!myId) return;
    const poll = async () => {
      if (phase !== 'idle') return;
      const { data } = await supabase.from('video_calls')
        .select('*').eq('callee_id', myId).eq('status','ringing')
        .order('created_at', { ascending: false }).limit(1);
      if (data?.length > 0) {
        const call = data[0];
        const { data: caller } = await supabase.from('users')
          .select('id,full_name,email,role,avatar_url').eq('id', call.caller_id).single();
        setIncoming({ ...call, callerUser: caller });
      } else if (incoming) {
        // Check if it was ended/rejected
        setIncoming(null);
      }
    };
    poll();
    const iv = setInterval(poll, 2000);
    return () => clearInterval(iv);
  }, [myId, phase]);

  // Poll for answer (caller side) and for ended status
  useEffect(() => {
    if (!roomId.current || phase === 'idle') return;
    const poll = async () => {
      const { data } = await supabase.from('video_calls')
        .select('*').eq('room_id', roomId.current).single();
      if (!data) return;

      if (data.status === 'ended' || data.status === 'rejected') {
        hangup(false); return;
      }
      // Caller waiting for answer
      if (data.status === 'active' && data.answer && phase === 'calling' && pc.current) {
        try {
          const sd = new RTCSessionDescription(data.answer);
          if (pc.current.signalingState === 'have-local-offer') {
            await pc.current.setRemoteDescription(sd);
          }
        } catch(e) { console.error('setRemoteDesc error:', e); }
      }
    };
    poll();
    const iv = setInterval(poll, 1500);
    return () => clearInterval(iv);
  }, [phase, roomId.current]);

  const getStream = async () => {
    const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    localStream.current = s;
    return s;
  };

  const buildPC = (rid) => {
    const p = new RTCPeerConnection(ICE);
    pc.current = p;
    localStream.current?.getTracks().forEach(t => p.addTrack(t, localStream.current));

    p.ontrack = (e) => {
      const stream = e.streams[0];
      const attach = () => {
        if (remoteVid.current) { remoteVid.current.srcObject = stream; }
        else { setTimeout(attach, 200); }
      };
      attach();
    };

    p.onicecandidate = async (e) => {
      if (e.candidate) {
        await supabase.from('video_ice_candidates').insert({
          room_id: rid, sender_id: myId, candidate: e.candidate.toJSON()
        });
      }
    };

    p.onconnectionstatechange = () => {
      console.log('PC:', p.connectionState);
      if (p.connectionState === 'connected') setPhase('active');
      if (['disconnected','failed','closed'].includes(p.connectionState)) hangup(false);
    };

    // Poll ICE candidates from remote
    const icePoll = setInterval(async () => {
      if (!pc.current || pc.current.connectionState === 'closed') { clearInterval(icePoll); return; }
      const { data } = await supabase.from('video_ice_candidates')
        .select('*').eq('room_id', rid).neq('sender_id', myId);
      for (const row of (data || [])) {
        try {
          if (pc.current.remoteDescription) {
            await pc.current.addIceCandidate(new RTCIceCandidate(row.candidate));
          }
        } catch {}
      }
    }, 1000);

    return p;
  };

  // CALLER: preview camera
  const startPreview = async (contact) => {
    setErr('');
    pendingContact.current = contact;
    try {
      await getStream();
      setRemote(contact);
      setPhase('preview');
    } catch(e) {
      setErr('Camera access denied. Please allow camera/mic permissions.');
    }
  };

  // CALLER: send call
  const sendCall = async () => {
    const contact = pendingContact.current;
    if (!contact) return;
    setPhase('calling');
    try {
      const rid = `room_${Date.now()}_${Math.random().toString(36).slice(2,7)}`;
      roomId.current = rid;
      const p = buildPC(rid);
      const offer = await p.createOffer();
      await p.setLocalDescription(offer);
      const { error: e } = await supabase.from('video_calls').insert({
        room_id: rid, caller_id: myId, callee_id: contact.id,
        status: 'ringing', offer: { type: offer.type, sdp: offer.sdp }
      });
      if (e) throw new Error(e.message);
    } catch(e) {
      setErr(e.message.includes('schema cache') ? 'Run videocall-schema.sql in Supabase first.' : e.message);
      setPhase('preview');
    }
  };

  // CALLEE: accept
  const acceptCall = async () => {
    if (!incoming) return;
    setErr('');
    try {
      await getStream();
      const rid = incoming.room_id;
      roomId.current = rid;
      const p = buildPC(rid);
      await p.setRemoteDescription(new RTCSessionDescription(incoming.offer));
      const answer = await p.createAnswer();
      await p.setLocalDescription(answer);
      await supabase.from('video_calls').update({
        status: 'active', answer: { type: answer.type, sdp: answer.sdp }
      }).eq('room_id', rid);
      setRemote(incoming.callerUser);
      setPhase('active');
      setIncoming(null);
    } catch(e) {
      setErr('Could not join: ' + e.message);
    }
  };

  const rejectCall = async () => {
    if (incoming) await supabase.from('video_calls').update({ status: 'rejected' }).eq('room_id', incoming.room_id);
    setIncoming(null);
  };

  const hangup = useCallback(async (updateDb = true) => {
    if (updateDb && roomId.current) {
      await supabase.from('video_calls').update({ status: 'ended' }).eq('room_id', roomId.current);
    }
    pc.current?.close(); pc.current = null;
    localStream.current?.getTracks().forEach(t => t.stop()); localStream.current = null;
    if (localVid.current) localVid.current.srcObject = null;
    if (remoteVid.current) remoteVid.current.srcObject = null;
    roomId.current = null;
    setPhase('idle'); setRemote(null); setCamOn(true); setMicOn(true);
  }, []);

  const toggleCam = () => {
    const t = localStream.current?.getVideoTracks()[0];
    if (t) { t.enabled = !t.enabled; setCamOn(t.enabled); }
  };
  const toggleMic = () => {
    const t = localStream.current?.getAudioTracks()[0];
    if (t) { t.enabled = !t.enabled; setMicOn(t.enabled); }
  };

  const myRole = profile?.role || 'student';
  if (myRole !== 'alumni' && myRole !== 'admin') {
    return <div className="min-h-screen bg-gray-900 flex items-center justify-center text-white">Video calls are available for Alumni and Admin only.</div>;
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white">

      {/* Incoming call toast */}
      {incoming && phase === 'idle' && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center backdrop-blur-sm">
          <div className="bg-gray-800 rounded-3xl p-8 text-center w-80 shadow-2xl border border-gray-700">
            <div className="w-20 h-20 bg-gradient-to-br from-blue-500 to-violet-600 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold animate-pulse">
              {ini(incoming.callerUser?.full_name, incoming.callerUser?.email)}
            </div>
            <p className="text-xl font-bold mb-1">{incoming.callerUser?.full_name || incoming.callerUser?.email}</p>
            <p className="text-gray-400 text-sm capitalize mb-2">{incoming.callerUser?.role}</p>
            <p className="text-green-400 text-sm mb-8 animate-pulse">📹 Incoming video call...</p>
            <div className="flex gap-8 justify-center">
              <div className="text-center">
                <button onClick={rejectCall} className="w-16 h-16 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center transition-all hover:scale-105 shadow-lg">
                  <svg className="w-7 h-7" fill="currentColor" viewBox="0 0 24 24"><path d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1-9.4 0-17-7.6-17-17 0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1L6.6 10.8z"/></svg>
                </button>
                <p className="text-xs text-gray-400 mt-2">Decline</p>
              </div>
              <div className="text-center">
                <button onClick={acceptCall} className="w-16 h-16 bg-green-500 hover:bg-green-600 rounded-full flex items-center justify-center transition-all hover:scale-105 shadow-lg">
                  <svg className="w-7 h-7" fill="currentColor" viewBox="0 0 24 24"><path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/></svg>
                </button>
                <p className="text-xs text-gray-400 mt-2">Accept</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {phase !== 'idle' ? (
        <div className="h-screen flex flex-col">
          {/* Video area */}
          <div className="flex-1 relative bg-black overflow-hidden">
            {/* Remote video (full screen) */}
            <video ref={remoteVid} autoPlay playsInline className="w-full h-full object-cover" />

            {/* Overlay when not yet connected */}
            {phase !== 'active' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900">
                {phase === 'preview' ? (
                  <>
                    <video ref={localVid} autoPlay playsInline muted className="w-full h-full object-cover absolute inset-0" />
                    <div className="absolute inset-0 bg-black/40 flex flex-col items-end justify-end p-6">
                      <div className="bg-black/60 px-4 py-2 rounded-xl text-sm">
                        📹 Camera preview — click Call to connect
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="w-28 h-28 bg-gradient-to-br from-blue-500 to-violet-600 rounded-full flex items-center justify-center text-4xl font-bold mb-5 shadow-2xl">
                      {ini(remote?.full_name, remote?.email)}
                    </div>
                    <p className="text-2xl font-bold mb-1">{remote?.full_name || remote?.email}</p>
                    <p className="text-gray-400 capitalize text-sm mb-3">{remote?.role}</p>
                    <p className="text-blue-400 animate-pulse">📞 Calling...</p>
                  </>
                )}
              </div>
            )}

            {/* Active call overlays */}
            {phase === 'active' && (
              <>
                <div className="absolute top-4 left-4 bg-black/60 px-3 py-1.5 rounded-xl text-sm backdrop-blur-sm">
                  {remote?.full_name || remote?.email}
                </div>
                <div className="absolute top-4 right-4 bg-black/60 px-3 py-1.5 rounded-xl text-sm font-mono backdrop-blur-sm text-green-400">
                  🔴 {fmt(secs)}
                </div>
                {/* Local PiP */}
                <div className="absolute bottom-24 right-4 w-44 h-32 rounded-2xl overflow-hidden border-2 border-gray-600 shadow-2xl bg-gray-800">
                  <video ref={localVid} autoPlay playsInline muted className="w-full h-full object-cover" />
                  {!camOn && <div className="absolute inset-0 bg-gray-800 flex items-center justify-center text-xs text-gray-400">Cam off</div>}
                  <div className="absolute bottom-1 left-0 right-0 text-center text-xs text-white/60">You</div>
                </div>
              </>
            )}
          </div>

          {/* Controls */}
          <div className="bg-gray-900 border-t border-gray-800 py-5 flex items-center justify-center gap-6 flex-shrink-0">
            <CtrlBtn on={micOn} onClick={toggleMic} offColor="bg-red-500"
              onIcon={<svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm-1-9c0-.55.45-1 1-1s1 .45 1 1v6c0 .55-.45 1-1 1s-1-.45-1-1V5zm6 6c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/></svg>}
              offIcon={<svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V5c0-1.66-1.34-3-3-3S9 3.34 9 5v.18l5.98 5.99zM4.27 3L3 4.27l6.01 6.01V11c0 1.66 1.34 3 3 3 .23 0 .44-.03.65-.08l1.66 1.66c-.71.33-1.5.52-2.31.52-2.76 0-5.3-2.1-5.3-5.1H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3z"/></svg>}
              label={micOn ? 'Mute' : 'Unmute'} />

            <CtrlBtn on={camOn} onClick={toggleCam} offColor="bg-red-500"
              onIcon={<svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/></svg>}
              offIcon={<svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M21 6.5l-4 4V7c0-.55-.45-1-1-1H9.82L21 17.18V6.5zM3.27 2L2 3.27 4.73 6H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.21 0 .39-.08.54-.18L19.73 21 21 19.73 3.27 2z"/></svg>}
              label={camOn ? 'Stop video' : 'Start video'} />

            {phase === 'preview' ? (
              <div className="text-center">
                <button onClick={sendCall} className="w-16 h-16 bg-green-500 hover:bg-green-600 rounded-full flex items-center justify-center transition-all hover:scale-105 shadow-lg">
                  <svg className="w-7 h-7" fill="currentColor" viewBox="0 0 24 24"><path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/></svg>
                </button>
                <p className="text-xs text-gray-500 mt-1">Call</p>
              </div>
            ) : (
              <div className="text-center">
                <button onClick={() => hangup(true)} className="w-16 h-16 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center transition-all hover:scale-105 shadow-lg">
                  <svg className="w-7 h-7" fill="currentColor" viewBox="0 0 24 24"><path d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1-9.4 0-17-7.6-17-17 0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1L6.6 10.8z"/></svg>
                </button>
                <p className="text-xs text-gray-500 mt-1">End call</p>
              </div>
            )}
          </div>

          {err && <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-red-900/80 text-red-200 px-4 py-2 rounded-xl text-sm">{err}</div>}
        </div>
      ) : (
        /* Contacts list */
        <div className="p-6">
          <div className="max-w-2xl mx-auto">
            <div className="mb-8">
              <h1 className="text-2xl font-bold">Video Calls</h1>
              <p className="text-gray-400 text-sm mt-1">Call people you're connected with</p>
            </div>
            {err && <div className="mb-4 bg-red-900/40 border border-red-700 text-red-300 px-4 py-3 rounded-xl text-sm">{err}</div>}
            {contacts.length === 0
              ? <div className="text-center py-16 text-gray-500">
                  <p className="mb-2">No connected users yet.</p>
                  <p className="text-xs text-gray-600">Connect with people first to start video calls.</p>
                </div>
              : <div className="space-y-3">
                  {contacts.map(c => (
                    <div key={c.id} className="bg-gray-800 rounded-2xl p-4 flex items-center gap-4 border border-gray-700 hover:border-gray-600 transition-colors">
                      <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-violet-600 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden shadow">
                        {c.avatar_url ? <img src={c.avatar_url} alt="" className="w-full h-full object-cover" /> : <span className="text-white font-bold">{ini(c.full_name, c.email)}</span>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold truncate">{c.full_name || c.email}</p>
                        <p className="text-gray-400 text-sm capitalize">{c.role}</p>
                      </div>
                      <button onClick={() => startPreview(c)} className="flex items-center gap-2 px-5 py-2.5 bg-green-600 hover:bg-green-700 text-white text-sm font-medium rounded-xl transition-all hover:scale-105 shadow">
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/></svg>
                        Call
                      </button>
                      <Link to={`/user/${c.id}`} className="px-3 py-2.5 bg-gray-700 hover:bg-gray-600 text-gray-300 text-sm font-medium rounded-xl transition-colors">
                        Profile
                      </Link>
                    </div>
                  ))}
                </div>
            }
          </div>
        </div>
      )}
    </div>
  );
}

function CtrlBtn({ on, onClick, onIcon, offIcon, offColor, label }) {
  return (
    <div className="text-center">
      <button onClick={onClick} className={`w-14 h-14 rounded-full flex items-center justify-center transition-all hover:scale-105 ${on ? 'bg-gray-700 hover:bg-gray-600' : `${offColor} hover:opacity-90`}`}>
        {on ? onIcon : offIcon}
      </button>
      <p className="text-xs text-gray-500 mt-1">{label}</p>
    </div>
  );
}
