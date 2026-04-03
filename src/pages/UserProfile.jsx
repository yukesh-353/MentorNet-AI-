import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { isOnline, onlineLabel } from '../shared/lib/onlineStatus';

const roleColor = (role) => {
  if (role === 'admin') return 'bg-red-500';
  if (role === 'alumni') return 'bg-orange-500';
  return 'bg-blue-500';
};
const roleBadge = (role) => {
  if (role === 'admin') return 'bg-red-100 text-red-700 border-red-200';
  if (role === 'alumni') return 'bg-orange-100 text-orange-700 border-orange-200';
  return 'bg-blue-100 text-blue-700 border-blue-200';
};

function Section({ title, children }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 mb-4">
      <h2 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4">{title}</h2>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

function Field({ label, value, link, icon }) {
  if (!value && value !== 0) return null;
  return (
    <div className="flex items-start gap-3">
      {icon && <div className="w-8 h-8 bg-gray-100 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">{icon}</div>}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-0.5">{label}</p>
        {link
          ? <a href={value} target="_blank" rel="noreferrer"
              className="text-blue-600 hover:underline text-sm break-all flex items-center gap-1">
              {value}
              <svg className="w-3 h-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
            </a>
          : <p className="text-gray-900 text-sm">{value}</p>
        }
      </div>
    </div>
  );
}

export default function UserProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { profile: myProfile, user } = useAuth();
  const myId = myProfile?.id || user?.id;

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [connStatus, setConnStatus] = useState('none');
  const [connId, setConnId] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (!id) return;
    loadProfile();
  }, [id, myId]);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const { data } = await supabase.from('users')
        .select('*')
        .eq('id', id).single();
      setProfile(data);

      if (myId && myId !== id) {
        const { data: conn } = await supabase.from('connections').select('*')
          .or(`and(requester_id.eq.${myId},receiver_id.eq.${id}),and(requester_id.eq.${id},receiver_id.eq.${myId})`)
          .maybeSingle();
        if (conn) {
          setConnId(conn.id);
          if (conn.status === 'accepted') setConnStatus('connected');
          else if (conn.status === 'pending' && conn.requester_id === myId) setConnStatus('sent');
          else if (conn.status === 'pending' && conn.receiver_id === myId) setConnStatus('received');
        }
      }
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const sendRequest = async () => {
    setActionLoading(true);
    try {
      const { data } = await supabase.from('connections')
        .insert({ requester_id: myId, receiver_id: id, status: 'pending' }).select().single();
      setConnId(data.id); setConnStatus('sent');
    } catch (e) { console.error(e); }
    finally { setActionLoading(false); }
  };

  const cancelRequest = async () => {
    setActionLoading(true);
    try {
      await supabase.from('connections').delete().eq('id', connId);
      setConnStatus('none'); setConnId(null);
    } catch (e) { console.error(e); }
    finally { setActionLoading(false); }
  };

  const respondRequest = async (status) => {
    setActionLoading(true);
    try {
      await supabase.from('connections').update({ status }).eq('id', connId);
      setConnStatus(status === 'accepted' ? 'connected' : 'none');
    } catch (e) { console.error(e); }
    finally { setActionLoading(false); }
  };

  if (loading) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (!profile) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <p className="text-gray-500">User not found.</p>
    </div>
  );

  const isOwnProfile = myId === id;
  const displayName = profile.full_name || profile.email;

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-2xl mx-auto">

        {/* Back */}
        <button onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-gray-500 hover:text-gray-700 text-sm mb-5 transition-colors">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back
        </button>

        {/* Hero card */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 mb-4">
          <div className="flex items-start gap-5">
            {/* Avatar */}
            <div className={`w-24 h-24 rounded-2xl flex items-center justify-center overflow-hidden flex-shrink-0 shadow-md relative ${!profile.avatar_url ? roleColor(profile.role) : ''}`}>
              {profile.avatar_url
                ? <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" />
                : <span className="text-white text-3xl font-bold">{displayName[0].toUpperCase()}</span>
              }
              {/* Online indicator */}
              <span className={`absolute bottom-1 right-1 w-4 h-4 rounded-full border-2 border-white ${isOnline(profile.last_seen) ? 'bg-green-400' : 'bg-gray-400'}`} />
            </div>

            {/* Name + role + actions */}
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <h1 className="text-2xl font-bold text-gray-900">{displayName}</h1>
                  <p className="text-gray-500 text-sm mt-0.5">{profile.email}</p>
                  <div className="flex items-center gap-2 mt-2 flex-wrap">
                    <span className={`px-3 py-0.5 text-xs font-semibold rounded-full capitalize border ${roleBadge(profile.role)}`}>
                      {profile.role}
                    </span>
                    <span className={`flex items-center gap-1 text-xs font-medium ${isOnline(profile.last_seen) ? 'text-green-600' : 'text-gray-400'}`}>
                      <span className={`w-2 h-2 rounded-full ${isOnline(profile.last_seen) ? 'bg-green-500 animate-pulse' : 'bg-gray-300'}`} />
                      {onlineLabel(profile.last_seen)}
                    </span>
                    {profile.position && profile.company && (
                      <span className="text-gray-600 text-sm">{profile.position} · {profile.company}</span>
                    )}
                  </div>
                </div>

                {/* Connection actions */}
                {!isOwnProfile && myId && (
                  <div className="flex gap-2 flex-shrink-0">
                    {connStatus === 'none' && (
                      <button onClick={sendRequest} disabled={actionLoading}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-xl disabled:opacity-50 transition-colors">
                        {actionLoading ? '...' : 'Connect'}
                      </button>
                    )}
                    {connStatus === 'sent' && (
                      <button onClick={cancelRequest} disabled={actionLoading}
                        className="px-4 py-2 bg-orange-50 border border-orange-200 text-orange-700 text-sm font-medium rounded-xl disabled:opacity-50">
                        {actionLoading ? '...' : '✓ Request Sent'}
                      </button>
                    )}
                    {connStatus === 'connected' && (
                      <span className="px-4 py-2 bg-green-50 border border-green-200 text-green-700 text-sm font-medium rounded-xl">
                        ✓ Connected
                      </span>
                    )}
                    {connStatus === 'received' && (
                      <div className="flex gap-2">
                        <button onClick={() => respondRequest('accepted')} disabled={actionLoading}
                          className="px-3 py-2 bg-green-600 hover:bg-green-700 text-white text-sm rounded-xl disabled:opacity-50">
                          Accept
                        </button>
                        <button onClick={() => respondRequest('rejected')} disabled={actionLoading}
                          className="px-3 py-2 bg-red-100 hover:bg-red-200 text-red-700 text-sm rounded-xl disabled:opacity-50">
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {isOwnProfile && (
                  <button onClick={() => navigate('/profile')}
                    className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-medium rounded-xl transition-colors flex items-center gap-1.5">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                    Edit Profile
                  </button>
                )}
              </div>

              {/* Bio */}
              {profile.bio && (
                <p className="mt-4 text-gray-600 text-sm bg-gray-50 rounded-xl p-3 leading-relaxed">{profile.bio}</p>
              )}
            </div>
          </div>
        </div>

        {/* Personal Info */}
        <Section title="Personal Information">
          <Field label="Full Name" value={profile.full_name}
            icon={<svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>} />
          <Field label="Email" value={profile.email}
            icon={<svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>} />
          <Field label="Date of Birth" value={profile.date_of_birth}
            icon={<svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>} />
          <Field label="Phone Number" value={profile.phone_number}
            icon={<svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>} />
        </Section>

        {/* Education */}
        {(profile.university || profile.department || profile.degree || profile.graduation_year || profile.cgpa) && (
          <Section title="Education">
            <Field label="University" value={profile.university}
              icon={<svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l9-5-9-5-9 5 9 5z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z" /></svg>} />
            <Field label="Degree" value={profile.degree}
              icon={<svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>} />
            <Field label="Department" value={profile.department}
              icon={<svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>} />
            <Field label="Graduation Year" value={profile.graduation_year}
              icon={<svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>} />
            {profile.cgpa && (
              <Field label="CGPA" value={`${profile.cgpa} / 10`}
                icon={<svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" /></svg>} />
            )}
          </Section>
        )}

        {/* Career */}
        {(profile.company || profile.position) && (
          <Section title="Career">
            <Field label="Company" value={profile.company}
              icon={<svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>} />
            <Field label="Position / Role" value={profile.position}
              icon={<svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6v6m-4-6v6" /></svg>} />
          </Section>
        )}

        {/* Social Links */}
        {(profile.linkedin_url || profile.github_url) && (
          <Section title="Social Links">
            {profile.linkedin_url && (
              <Field label="LinkedIn" value={profile.linkedin_url} link
                icon={
                  <svg className="w-4 h-4 text-blue-600" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
                  </svg>
                } />
            )}
            {profile.github_url && (
              <Field label="GitHub" value={profile.github_url} link
                icon={
                  <svg className="w-4 h-4 text-gray-800" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
                  </svg>
                } />
            )}
          </Section>
        )}

        {/* Empty state */}
        {!profile.bio && !profile.university && !profile.company && !profile.linkedin_url && !profile.github_url && !profile.phone_number && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-8 text-center text-gray-400">
            <svg className="w-12 h-12 mx-auto mb-3 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            <p className="font-medium">Profile not fully set up yet</p>
            <p className="text-sm mt-1">This user hasn't added their details yet.</p>
          </div>
        )}
      </div>
    </div>
  );
}
