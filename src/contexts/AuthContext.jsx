import { createContext, useContext, useEffect, useState, useRef } from 'react';
import { supabase, USER_ROLES, dbHelpers } from '../lib/supabase';

const AuthContext = createContext({});

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;

    // onAuthStateChange fires INITIAL_SESSION immediately on mount —
    // no need for a separate getSession() call which causes double-loading.
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, s) => {
        if (!mountedRef.current) return;
        console.log('Auth state change:', event, s?.user?.email);

        setSession(s);

        if (event === 'SIGNED_OUT' || !s?.user) {
          setUser(null);
          setProfile(null);
          setLoading(false);
          return;
        }

        // On token refresh, don't reload profile — just update the session/user
        // This prevents overwriting avatar_url and other fields the user just updated
        if (event === 'TOKEN_REFRESHED') {
          setUser(s.user);
          return;
        }

        // SIGNED_IN or INITIAL_SESSION — load full profile
        if (s?.user) {
          await loadProfile(s.user);
        }
      }
    );

    return () => {
      mountedRef.current = false;
      subscription.unsubscribe();
    };
  }, []);

  // Heartbeat — update last_seen every 2 minutes while logged in
  useEffect(() => {
    if (!user?.id) return;
    const updateSeen = () => {
      supabase.from('users').update({ last_seen: new Date().toISOString() }).eq('id', user.id).then(() => {});
    };
    updateSeen();
    const interval = setInterval(updateSeen, 2 * 60 * 1000);
    return () => clearInterval(interval);
  }, [user?.id]);

  const loadProfile = async (authUser) => {
    try {
      const fetchWithTimeout = Promise.race([
        dbHelpers.getUserProfile(authUser.id),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 5000))
      ]);

      const p = await fetchWithTimeout;

      if (!mountedRef.current) return;

      if (p) {
        const metaRole = authUser.user_metadata?.role || authUser.user_metadata?.userType || null;
        setUser(authUser);
        setProfile({ ...p, role: p.role || metaRole });
        // Update last_seen on login
        supabase.from('users').update({ last_seen: new Date().toISOString() }).eq('id', authUser.id).then(() => {});
      } else {
        // No row in DB — build from auth metadata
        setUser(authUser);
        setProfile(buildFallbackProfile(authUser));
      }
    } catch (err) {
      console.warn('Profile load failed:', err.message);
      if (!mountedRef.current) return;
      setUser(authUser);
      setProfile(buildFallbackProfile(authUser));
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  const buildFallbackProfile = (authUser) => {
    const isAdmin = authUser.email === 'admin@gmail.com';
    const metaRole = authUser.user_metadata?.role || authUser.user_metadata?.userType || null;
    return {
      id: authUser.id,
      email: authUser.email,
      full_name: isAdmin ? 'Admin User' : (authUser.user_metadata?.full_name || authUser.email),
      role: isAdmin ? 'admin' : metaRole,
      approval_status: 'approved',
      is_active: true,
    };
  };

  // ── Auth methods ──────────────────────────────────────────────────────────

  const signIn = async (email, password, roleHint = null) => {
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });

      if (error) {
        if (error.message?.includes('Invalid login credentials')) {
          const { data: exists } = await supabase
            .from('users')
            .select('id, approval_status')
            .eq('email', email.toLowerCase())
            .maybeSingle();

          if (exists?.approval_status === 'rejected') {
            throw new Error('Your account has been rejected. Please contact support.');
          }
          if (exists) {
            throw new Error('Incorrect password. Please try again.');
          }
          throw new Error('No account found with this email address.');
        }
        if (error.message?.includes('Email not confirmed')) {
          throw new Error('Please confirm your email before signing in.');
        }
        throw new Error(error.message || 'Login failed');
      }

      if (!data.user) throw new Error('Login failed: no user returned');

      // Skip approval check for admin
      if (data.user.email !== 'admin@gmail.com') {
        const { data: p } = await supabase
          .from('users')
          .select('approval_status, role')
          .eq('id', data.user.id)
          .maybeSingle();

        if (p?.approval_status === 'pending') {
          await supabase.auth.signOut();
          throw new Error('Your account is pending admin approval. Please wait for approval before logging in.');
        }
        if (p?.approval_status === 'rejected') {
          await supabase.auth.signOut();
          throw new Error('Your account registration has been rejected. Please contact support.');
        }

        // If role is missing in DB, patch it using the roleHint from login form
        if (p && !p.role && roleHint) {
          await supabase.from('users').update({ role: roleHint }).eq('id', data.user.id);
        }
      }

      // Check for approved password reset request
      const { data: resetReq } = await supabase
        .from('password_reset_requests')
        .select('id,new_password')
        .eq('user_id', data.user.id)
        .eq('status', 'approved')
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (resetReq?.new_password) {
        // Apply the new password
        await supabase.auth.updateUser({ password: resetReq.new_password });
        // Mark request as consumed
        await supabase.from('password_reset_requests').update({ status: 'rejected', new_password: null }).eq('id', resetReq.id);
      }

      // Store roleHint in user metadata as fallback for loadProfile
      if (roleHint && data.user.email !== 'admin@gmail.com') {
        await supabase.auth.updateUser({ data: { role: roleHint } });
      }

      return { success: true, user: data.user };
    } finally {
      setLoading(false);
    }
  };

  const signUp = async (email, password, userData) => {
    setLoading(true);
    try {
      const { data: authData, error: authError } = await supabase.auth.signUp({ email, password });
      if (authError) throw authError;

      if (authData.user) {
        await new Promise(r => setTimeout(r, 1000));

        const profileData = {
          id: authData.user.id,
          email: authData.user.email,
          full_name: userData.name || '',
          role: userData.userType || 'student',
          is_mentor: userData.userType === 'alumni',
          is_active: true,
          approval_status: 'pending',
        };

        if (userData.university) profileData.university = userData.university;
        if (userData.graduationYear) {
          const y = parseInt(userData.graduationYear);
          if (!isNaN(y)) profileData.graduation_year = y;
        }
        if (userData.company) profileData.company = userData.company;
        if (userData.position) profileData.position = userData.position;

        const { error: profileError } = await supabase.from('users').insert(profileData);
        if (profileError) throw new Error(`Database error: ${profileError.message}`);

        if (userData.skills?.length > 0) {
          try { await addUserSkills(authData.user.id, userData.skills); } catch {}
        }

        return {
          success: true,
          needsApproval: true,
          message: 'Registration successful! Your account is pending admin approval.',
          user: authData.user,
        };
      }
    } catch (err) {
      if (err.message?.includes('duplicate key')) throw new Error('An account with this email already exists');
      throw new Error(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      // Always clear state regardless of signOut success
      setUser(null);
      setProfile(null);
      setSession(null);
    }
  };

  const resetPassword = async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw new Error(error.message);
    return { success: true, message: 'Password reset email sent!' };
  };

  const updatePassword = async (newPassword) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
    return { success: true, message: 'Password updated successfully!' };
  };

  const addUserSkills = async (userId, skillNames) => {
    for (const skillName of skillNames) {
      try {
        let { data: skill, error } = await supabase
          .from('skills').select('id').eq('name', skillName).single();

        if (error?.code === 'PGRST116') {
          const { data: newSkill } = await supabase
            .from('skills').insert({ name: skillName, category: 'General' }).select('id').single();
          skill = newSkill;
        }

        if (skill?.id) {
          await supabase.from('user_skills').insert({
            user_id: userId, skill_id: skill.id, proficiency_level: 3,
          }).select();
        }
      } catch {}
    }
  };

  // ── Admin approval methods ────────────────────────────────────────────────

  const approveUser = async (userId) => {
    if (profile?.role !== 'admin') throw new Error('Only admins can approve users');
    const { error } = await supabase.from('users').update({
      approval_status: 'approved',
      approved_by: profile.id,
      approved_at: new Date().toISOString(),
    }).eq('id', userId);
    if (error) throw new Error(error.message);
    return { success: true };
  };

  const rejectUser = async (userId, reason = null) => {
    if (profile?.role !== 'admin') throw new Error('Only admins can reject users');
    const { error } = await supabase.from('users').update({
      approval_status: 'rejected',
      rejection_reason: reason,
    }).eq('id', userId);
    if (error) throw new Error(error.message);
    return { success: true };
  };

  const getPendingUsers = async () => {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('approval_status', 'pending')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return data || [];
  };

  const getApprovedUsers = async () => {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('approval_status', 'approved')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return data || [];
  };

  // ── Legacy aliases ────────────────────────────────────────────────────────
  const login = signIn;
  const register = (userData) => signUp(userData.email, userData.password, userData);
  const logout = signOut;
  const forgotPassword = (email) => resetPassword(email);

  const value = {
    user: profile || user,
    profile,
    setProfile,
    session,
    loading,
    signIn, signUp, signOut, resetPassword, updatePassword,
    login, register, logout, forgotPassword,
    addUserSkills,
    approveUser, rejectUser, getPendingUsers, getApprovedUsers,
    isAdmin: profile?.role === USER_ROLES.ADMIN || user?.email === 'admin@gmail.com',
    isStudent: profile?.role === USER_ROLES.STUDENT,
    isAlumni: profile?.role === USER_ROLES.ALUMNI,
    isMentor: profile?.is_mentor === true,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
