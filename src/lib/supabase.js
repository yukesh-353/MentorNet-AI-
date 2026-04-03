import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://kxrarzqkknrthyiujfvh.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt4cmFyenFra25ydGh5aXVqZnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQzNTI5NjYsImV4cCI6MjA4OTkyODk2Nn0.FKRKPK9uKpafuieaImd1sjQ83bfaPX_0CGHf2EdKQZY';

// Each tab gets a unique ID stored in sessionStorage.
// sessionStorage is per-tab and survives refreshes but NOT shared across tabs.
const getTabId = () => {
  let id = sessionStorage.getItem('_mentornet_tab_id');
  if (!id) {
    id = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem('_mentornet_tab_id', id);
  }
  return id;
};

const TAB_ID = getTabId();

// Per-tab storage using sessionStorage only.
// sessionStorage is NEVER shared between tabs — each tab is fully isolated.
const tabStorage = {
  getItem: (key) => sessionStorage.getItem(`${TAB_ID}:${key}`),
  setItem: (key, value) => sessionStorage.setItem(`${TAB_ID}:${key}`, value),
  removeItem: (key) => sessionStorage.removeItem(`${TAB_ID}:${key}`),
};

// Create one Supabase client per tab with isolated storage
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: tabStorage,
    storageKey: `mentornet_${TAB_ID}`,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false, // prevent cross-tab URL token sharing
  },
});

export const USER_ROLES = {
  STUDENT: 'student',
  ALUMNI: 'alumni',
  ADMIN: 'admin',
};

export const dbHelpers = {
  async getUserProfile(userId) {
    try {
      console.log('Fetching profile for user ID:', userId);
      const { data, error } = await supabase
        .from('users')
        .select('id, email, full_name, role, approval_status, is_active, is_mentor, university, company, position, graduation_year, bio, avatar_url, created_at')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        console.error('Database error fetching profile:', error);
        throw error;
      }

      console.log('Profile fetched successfully:', data);
      return data;
    } catch (error) {
      console.error('getUserProfile error:', error);
      throw error;
    }
  },

  async updateUserProfile(userId, updates) {
    const { data, error } = await supabase
      .from('users')
      .update(updates)
      .eq('id', userId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async getMentors() {
    const { data, error } = await supabase
      .from('users')
      .select('*, user_skills(skills(*))')
      .eq('role', USER_ROLES.ALUMNI)
      .eq('is_mentor', true);

    if (error) throw error;
    return data;
  },
};
