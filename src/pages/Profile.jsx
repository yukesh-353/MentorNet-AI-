import { useState, useRef, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';

const roleColor = (role) => {
  if (role === 'admin') return 'bg-red-500';
  if (role === 'alumni') return 'bg-orange-500';
  return 'bg-blue-500';
};

function Profile() {
  const { profile, user, setProfile } = useAuth();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [msg, setMsg] = useState(null);
  const [localAvatarUrl, setLocalAvatarUrl] = useState(null);
  const fileRef = useRef(null);

  // Sync localAvatarUrl when profile.avatar_url changes (e.g. after DB reload)
  useEffect(() => {
    if (profile?.avatar_url) {
      setLocalAvatarUrl(profile.avatar_url);
    }
  }, [profile?.avatar_url]);

  const [form, setForm] = useState({
    full_name: profile?.full_name || '',
    bio: profile?.bio || '',
    university: profile?.university || '',
    graduation_year: profile?.graduation_year || '',
    company: profile?.company || '',
    position: profile?.position || '',
    date_of_birth: profile?.date_of_birth || '',
    phone_number: profile?.phone_number || '',
    linkedin_url: profile?.linkedin_url || '',
    github_url: profile?.github_url || '',
    cgpa: profile?.cgpa || '',
    department: profile?.department || '',
    degree: profile?.degree || '',
  });

  const displayName = profile?.full_name || user?.email || 'User';
  const role = profile?.role || 'student';
  // localAvatarUrl is set immediately after upload for instant display
  const avatarUrl = localAvatarUrl || profile?.avatar_url || null;

  // Sync form when profile updates (e.g. after avatar upload reloads profile)
  useEffect(() => {
    if (profile) {
      setForm({
        full_name: profile.full_name || '',
        bio: profile.bio || '',
        university: profile.university || '',
        graduation_year: profile.graduation_year || '',
        company: profile.company || '',
        position: profile.position || '',
        date_of_birth: profile.date_of_birth || '',
        phone_number: profile.phone_number || '',
        linkedin_url: profile.linkedin_url || '',
        github_url: profile.github_url || '',
        cgpa: profile.cgpa || '',
        department: profile.department || '',
        degree: profile.degree || '',
      });
    }
  }, [profile?.id]); // only re-init when user changes, not on every profile update

  const showMsg = (text, isError = false) => {
    setMsg({ text, isError });
    setTimeout(() => setMsg(null), 3000);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const updates = {
        full_name: form.full_name.trim(),
        bio: form.bio.trim(),
        university: form.university.trim() || null,
        graduation_year: form.graduation_year ? parseInt(form.graduation_year) : null,
        company: form.company.trim() || null,
        position: form.position.trim() || null,
        date_of_birth: form.date_of_birth || null,
        phone_number: form.phone_number.trim() || null,
        linkedin_url: form.linkedin_url.trim() || null,
        github_url: form.github_url.trim() || null,
        cgpa: form.cgpa ? parseFloat(form.cgpa) : null,
        department: form.department.trim() || null,
        degree: form.degree || null,
      };
      const { data, error } = await supabase
        .from('users').update(updates).eq('id', profile.id).select().single();
      if (error) throw error;
      // Update local profile state
      if (typeof setProfile === 'function') setProfile(prev => ({ ...prev, ...data }));
      setEditing(false);
      showMsg('Profile updated successfully');
    } catch (err) {
      showMsg('Failed to save: ' + err.message, true);
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { showMsg('Image must be under 2MB', true); return; }

    // Show preview instantly using blob URL
    const blobUrl = URL.createObjectURL(file);
    setLocalAvatarUrl(blobUrl);
    setUploadingAvatar(true);

    try {
      const ext = file.name.split('.').pop().toLowerCase();
      const path = `${profile.id}/avatar.${ext}`;

      await supabase.storage.createBucket('avatars', { public: true }).catch(() => {});

      const { error: uploadError } = await supabase.storage
        .from('avatars').upload(path, file, { upsert: true, contentType: file.type });
      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(path);
      // Save URL with version param to DB so it persists across reloads
      const finalUrl = `${publicUrl}?v=${Date.now()}`;

      const { error } = await supabase
        .from('users').update({ avatar_url: finalUrl }).eq('id', profile.id);
      if (error) throw error;

      // Update context and local state with the real URL
      if (typeof setProfile === 'function') setProfile(prev => ({ ...prev, avatar_url: finalUrl }));
      setLocalAvatarUrl(finalUrl);
      showMsg('Profile picture updated');
    } catch (err) {
      // Revert preview on error
      setLocalAvatarUrl(null);
      if (err.message?.includes('Bucket not found') || err.message?.includes('bucket')) {
        showMsg('Run create-storage-bucket.sql in Supabase SQL Editor first.', true);
      } else {
        showMsg('Upload failed: ' + err.message, true);
      }
    } finally {
      setUploadingAvatar(false);
      // Reset file input
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-2xl mx-auto">
        {/* Header card */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 mb-4">
          <div className="flex items-start gap-5">
            {/* Avatar */}
            <div className="relative flex-shrink-0">
              <div className={`w-20 h-20 rounded-full flex items-center justify-center overflow-hidden ${!avatarUrl ? roleColor(role) : ''}`}>
                {avatarUrl
                  ? <img src={avatarUrl} alt="avatar" className="w-full h-full object-cover" />
                  : <span className="text-white text-2xl font-bold">{displayName.charAt(0).toUpperCase()}</span>
                }
              </div>
              <button
                onClick={() => fileRef.current?.click()}
                disabled={uploadingAvatar}
                className="absolute -bottom-1 -right-1 w-7 h-7 bg-blue-600 hover:bg-blue-700 text-white rounded-full flex items-center justify-center shadow-md transition-colors"
                title="Change photo"
              >
                {uploadingAvatar
                  ? <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  : <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                }
              </button>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
            </div>

            {/* Name + role */}
            <div className="flex-1 min-w-0">
              <h1 className="text-xl font-bold text-gray-900">{displayName}</h1>
              <p className="text-gray-500 text-sm">{user?.email || profile?.email}</p>
              <span className={`inline-block mt-2 px-3 py-0.5 text-xs font-semibold rounded-full capitalize text-white ${roleColor(role)}`}>
                {role}
              </span>
            </div>

            {/* Edit button */}
            <button
              onClick={() => editing ? handleSave() : setEditing(true)}
              disabled={saving}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-xl transition-colors disabled:opacity-60 flex items-center gap-2"
            >
              {saving
                ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Saving...</>
                : editing
                  ? <><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg> Save</>
                  : <><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg> Edit</>
              }
            </button>
          </div>

          {msg && (
            <div className={`mt-4 px-4 py-2.5 rounded-xl text-sm font-medium ${msg.isError ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-green-50 text-green-700 border border-green-200'}`}>
              {msg.text}
            </div>
          )}
        </div>

        {/* Details card */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5">
          <Field label="Full Name" value={form.full_name} editing={editing}
            onChange={v => setForm(f => ({ ...f, full_name: v }))} />

          <Field label="Bio" value={form.bio} editing={editing} multiline
            placeholder="Tell others about yourself..."
            onChange={v => setForm(f => ({ ...f, bio: v }))} />

          <Field label="Date of Birth" value={form.date_of_birth} editing={editing}
            type="date"
            onChange={v => setForm(f => ({ ...f, date_of_birth: v }))} />

          <Field label="Phone Number" value={form.phone_number} editing={editing}
            type="tel" placeholder="+1 234 567 8900"
            onChange={v => setForm(f => ({ ...f, phone_number: v }))} />

          {(role === 'student' || role === 'alumni') && (
            <Field label="University" value={form.university} editing={editing}
              onChange={v => setForm(f => ({ ...f, university: v }))} />
          )}

          {(role === 'student' || role === 'alumni') && (
            <Field label="Graduation Year" value={form.graduation_year} editing={editing}
              type="number" placeholder="e.g. 2025"
              onChange={v => setForm(f => ({ ...f, graduation_year: v }))} />
          )}

          {(role === 'student' || role === 'alumni') && (
            <div>
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Degree</p>
              {editing ? (
                <select value={form.degree} onChange={e => setForm(f => ({ ...f, degree: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 focus:outline-none focus:border-blue-500">
                  <option value="">Select degree</option>
                  <option value="B.E">B.E (Bachelor of Engineering)</option>
                  <option value="B.Tech">B.Tech (Bachelor of Technology)</option>
                  <option value="M.E">M.E (Master of Engineering)</option>
                  <option value="M.Tech">M.Tech (Master of Technology)</option>
                  <option value="MBA">MBA</option>
                  <option value="MCA">MCA</option>
                  <option value="BCA">BCA</option>
                  <option value="BSc">BSc</option>
                  <option value="MSc">MSc</option>
                </select>
              ) : (
                <p className="text-gray-900 text-sm">{form.degree || <span className="text-gray-400 italic">Not set</span>}</p>
              )}
            </div>
          )}

          {(role === 'student' || role === 'alumni') && (
            <Field label="Department" value={form.department} editing={editing}
              placeholder="e.g. Computer Science, Mechanical, ECE..."
              onChange={v => setForm(f => ({ ...f, department: v }))} />
          )}

          {(role === 'student' || role === 'alumni') && (
            <Field label="CGPA (out of 10)" value={form.cgpa} editing={editing}
              type="number" placeholder="e.g. 8.5"
              onChange={v => setForm(f => ({ ...f, cgpa: v }))} />
          )}

          {(role === 'alumni' || role === 'admin') && (
            <Field label="Company" value={form.company} editing={editing}
              onChange={v => setForm(f => ({ ...f, company: v }))} />
          )}

          {(role === 'alumni' || role === 'admin') && (
            <Field label="Position" value={form.position} editing={editing}
              onChange={v => setForm(f => ({ ...f, position: v }))} />
          )}

          <div className="border-t border-gray-100 pt-5">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Social Links</p>
            <div className="space-y-4">
              <div>
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                  <svg className="w-3.5 h-3.5 text-blue-600" fill="currentColor" viewBox="0 0 24 24"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
                  LinkedIn
                </p>
                {editing
                  ? <input type="url" value={form.linkedin_url} onChange={e => setForm(f => ({ ...f, linkedin_url: e.target.value }))}
                      placeholder="https://linkedin.com/in/yourprofile"
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 focus:outline-none focus:border-blue-500" />
                  : form.linkedin_url
                    ? <a href={form.linkedin_url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline text-sm truncate block">{form.linkedin_url}</a>
                    : <p className="text-gray-400 italic text-sm">Not set</p>
                }
              </div>
              <div>
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                  <svg className="w-3.5 h-3.5 text-gray-800" fill="currentColor" viewBox="0 0 24 24"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/></svg>
                  GitHub
                </p>
                {editing
                  ? <input type="url" value={form.github_url} onChange={e => setForm(f => ({ ...f, github_url: e.target.value }))}
                      placeholder="https://github.com/yourusername"
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 focus:outline-none focus:border-blue-500" />
                  : form.github_url
                    ? <a href={form.github_url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline text-sm truncate block">{form.github_url}</a>
                    : <p className="text-gray-400 italic text-sm">Not set</p>
                }
              </div>
            </div>
          </div>

          {editing && (
            <button onClick={() => setEditing(false)}
              className="w-full py-2 text-sm text-gray-500 hover:text-gray-700 transition-colors">
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({ label, value, editing, onChange, multiline, type = 'text', placeholder }) {
  return (
    <div>
      <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">{label}</p>
      {editing
        ? multiline
          ? <textarea value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
              rows={3} className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 focus:outline-none focus:border-blue-500 resize-none" />
          : <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
              className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 focus:outline-none focus:border-blue-500" />
        : <p className="text-gray-900 text-sm">{value || <span className="text-gray-400 italic">Not set</span>}</p>
      }
    </div>
  );
}

export default Profile;
