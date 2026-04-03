import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';

function UserManagement() {
  const { user, profile } = useAuth();
  const [activeTab, setActiveTab] = useState('pending');
  const [pendingUsers, setPendingUsers] = useState([]);
  const [approvedUsers, setApprovedUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [newUser, setNewUser] = useState({
    name: '', email: '', password: '', userType: 'student',
    university: '', graduationYear: '', company: '', position: ''
  });

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      // Query all users directly — RLS SELECT policy must allow this
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('loadUsers error:', error);
        showMsg('Failed to load users: ' + error.message, true);
        return;
      }

      const all = data || [];
      setPendingUsers(all.filter(u => u.approval_status === 'pending'));
      setApprovedUsers(all.filter(u => u.approval_status === 'approved'));
    } catch (err) {
      console.error('loadUsers exception:', err);
      showMsg('Error loading users: ' + err.message, true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  const showMsg = (msg, isError = false) => {
    setActionMsg({ msg, isError });
    setTimeout(() => setActionMsg(null), 3000);
  };

  const handleApprove = async (userId) => {
    try {
      setLoading(true);
      const { error } = await supabase
        .from('users')
        .update({ approval_status: 'approved', approved_by: profile?.id, approved_at: new Date().toISOString() })
        .eq('id', userId);
      if (error) throw error;
      await loadUsers();
      showMsg('User approved successfully');
    } catch (err) {
      showMsg('Failed to approve: ' + err.message, true);
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async () => {
    if (!selectedUser) return;
    try {
      setLoading(true);
      const { error } = await supabase
        .from('users')
        .update({ approval_status: 'rejected', rejection_reason: rejectionReason || null })
        .eq('id', selectedUser.id);
      if (error) throw error;
      await loadUsers();
      setShowRejectModal(false);
      setSelectedUser(null);
      setRejectionReason('');
      showMsg('User rejected');
    } catch (err) {
      showMsg('Failed to reject: ' + err.message, true);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (userId) => {
    if (userId === profile?.id) { showMsg('Cannot delete your own account', true); return; }
    const u = approvedUsers.find(x => x.id === userId);
    if (!u || !window.confirm(`Delete ${u.full_name || u.email}?`)) return;
    try {
      setLoading(true);
      const { error } = await supabase.from('users').delete().eq('id', userId);
      if (error) throw error;
      await loadUsers();
      showMsg('User deleted');
    } catch (err) {
      showMsg('Failed to delete: ' + err.message, true);
    } finally {
      setLoading(false);
    }
  };

  const handleAddUser = async (e) => {
    e.preventDefault();
    if (!newUser.name || !newUser.email || !newUser.password) {
      showMsg('Please fill in all required fields', true); return;
    }
    try {
      setLoading(true);

      // Use regular signUp — admin.createUser requires service role key
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: newUser.email,
        password: newUser.password,
        options: { data: { full_name: newUser.name, role: newUser.userType } }
      });
      if (authError) throw authError;
      if (!authData.user) throw new Error('Failed to create auth user');

      // Insert profile directly
      const { error: profileError } = await supabase.from('users').insert({
        id: authData.user.id,
        email: newUser.email,
        full_name: newUser.name,
        role: newUser.userType,
        university: newUser.university || null,
        graduation_year: newUser.graduationYear ? parseInt(newUser.graduationYear) : null,
        company: newUser.company || null,
        position: newUser.position || null,
        is_mentor: newUser.userType === 'alumni',
        is_active: true,
        approval_status: 'approved',
        approved_by: profile?.id,
        approved_at: new Date().toISOString()
      });
      if (profileError) throw profileError;

      setNewUser({ name: '', email: '', password: '', userType: 'student', university: '', graduationYear: '', company: '', position: '' });
      setShowAddModal(false);
      await loadUsers();
      showMsg('User created successfully');
    } catch (err) {
      showMsg('Failed to create user: ' + err.message, true);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (d) => {
    if (!d) return '—';
    return new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  const roleBadge = (role) => {
    const map = {
      admin: 'bg-red-100 text-red-700 border-red-200',
      alumni: 'bg-orange-100 text-orange-700 border-orange-200',
      mentor: 'bg-blue-100 text-blue-700 border-blue-200',
      student: 'bg-green-100 text-green-700 border-green-200',
    };
    return map[role] || 'bg-gray-100 text-gray-700 border-gray-200';
  };

  const isAdmin = profile?.role === 'admin' || user?.email === 'admin@gmail.com';

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-xl p-8 border border-gray-200 shadow-sm text-center max-w-md">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h1 className="text-xl font-bold text-gray-900 mb-2">Access Denied</h1>
          <p className="text-gray-600">This page is only accessible to administrators.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">User Management</h1>
            <p className="text-gray-500 text-sm">Manage registration requests and approved users</p>
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors flex items-center gap-2 text-sm font-medium"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add User
          </button>
        </div>
      </div>

      <div className="p-6">
        {/* Action message */}
        {actionMsg && (
          <div className={`mb-4 px-4 py-3 rounded-lg text-sm font-medium flex items-center gap-2 ${
            actionMsg.isError ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-green-50 text-green-700 border border-green-200'
          }`}>
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
              {actionMsg.isError
                ? <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                : <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
              }
            </svg>
            {actionMsg.msg}
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          {[
            { label: 'Pending', value: pendingUsers.length, color: 'text-orange-600', bg: 'bg-orange-100' },
            { label: 'Approved', value: approvedUsers.length, color: 'text-green-600', bg: 'bg-green-100' },
            { label: 'Students', value: approvedUsers.filter(u => u.role === 'student').length, color: 'text-blue-600', bg: 'bg-blue-100' },
            { label: 'Alumni', value: approvedUsers.filter(u => u.role === 'alumni').length, color: 'text-purple-600', bg: 'bg-purple-100' },
          ].map(({ label, value, color, bg }) => (
            <div key={label} className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
              <p className="text-gray-500 text-sm">{label}</p>
              <p className={`text-2xl font-bold ${color}`}>{value}</p>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="flex border-b border-gray-200">
            {[
              { id: 'pending', label: 'Pending Requests', count: pendingUsers.length },
              { id: 'approved', label: 'Approved Users', count: approvedUsers.length },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-6 py-4 text-sm font-medium transition-colors ${
                  activeTab === tab.id
                    ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50'
                    : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                {tab.label}
                <span className={`px-2 py-0.5 rounded-full text-xs ${
                  activeTab === tab.id ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'
                }`}>
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="p-6">
            {loading ? (
              <div className="text-center py-12">
                <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                <p className="text-gray-500">Loading...</p>
              </div>
            ) : activeTab === 'pending' ? (
              pendingUsers.length === 0 ? (
                <div className="text-center py-12">
                  <div className="w-14 h-14 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
                    <svg className="w-7 h-7 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <p className="text-gray-900 font-medium">No Pending Requests</p>
                  <p className="text-gray-500 text-sm mt-1">All registration requests have been processed.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {pendingUsers.map(u => (
                    <div key={u.id} className="flex items-center justify-between p-4 bg-orange-50 border border-orange-200 rounded-xl">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden bg-gradient-to-br from-orange-400 to-red-500">
                          {u.avatar_url
                            ? <img src={u.avatar_url} alt="" className="w-full h-full object-cover" />
                            : <span className="text-white font-semibold text-sm">{(u.full_name || u.email || 'U').charAt(0).toUpperCase()}</span>
                          }
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">{u.full_name || 'No name'}</p>
                          <p className="text-sm text-gray-500">{u.email}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className={`px-2 py-0.5 text-xs font-medium rounded-full border ${roleBadge(u.role)}`}>
                              {u.role}
                            </span>
                            <span className="text-xs text-gray-400">{formatDate(u.created_at)}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-2 flex-shrink-0">
                        <button
                          onClick={() => handleApprove(u.id)}
                          disabled={loading}
                          className="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white text-sm rounded-lg transition-colors disabled:opacity-50"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => { setSelectedUser(u); setShowRejectModal(true); }}
                          disabled={loading}
                          className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-sm rounded-lg transition-colors disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : (
              approvedUsers.length === 0 ? (
                <div className="text-center py-12">
                  <div className="w-14 h-14 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
                    <svg className="w-7 h-7 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
                    </svg>
                  </div>
                  <p className="text-gray-900 font-medium">No Approved Users</p>
                  <p className="text-gray-500 text-sm mt-1">No users have been approved yet.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="text-left text-xs text-gray-500 uppercase tracking-wider border-b border-gray-200">
                        <th className="pb-3 pr-4">User</th>
                        <th className="pb-3 pr-4">Role</th>
                        <th className="pb-3 pr-4">University / Company</th>
                        <th className="pb-3 pr-4">Approved</th>
                        <th className="pb-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {approvedUsers.map(u => (
                        <tr key={u.id} className="hover:bg-gray-50">
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden bg-gradient-to-br from-blue-500 to-purple-600">
                                {u.avatar_url
                                  ? <img src={u.avatar_url} alt="" className="w-full h-full object-cover" />
                                  : <span className="text-white font-semibold text-xs">{(u.full_name || u.email || 'U').charAt(0).toUpperCase()}</span>
                                }
                              </div>
                              <div>
                                <p className="font-medium text-gray-900 text-sm">{u.full_name || 'No name'}</p>
                                <p className="text-xs text-gray-500">{u.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 pr-4">
                            <span className={`px-2 py-0.5 text-xs font-semibold rounded-full border ${roleBadge(u.role)}`}>
                              {u.role}
                            </span>
                          </td>
                          <td className="py-3 pr-4 text-sm text-gray-500">
                            {u.role === 'student' ? (u.university || '—') : (u.company || '—')}
                          </td>
                          <td className="py-3 pr-4 text-sm text-gray-500">{formatDate(u.approved_at || u.created_at)}</td>
                          <td className="py-3">
                            {u.id !== profile?.id && (
                              <button
                                onClick={() => handleDelete(u.id)}
                                disabled={loading}
                                className="text-red-500 hover:text-red-700 transition-colors text-sm flex items-center gap-1 disabled:opacity-50"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                                Delete
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}
          </div>
        </div>
      </div>

      {/* Reject Modal */}
      {showRejectModal && selectedUser && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Reject Registration</h3>
            <div className="bg-gray-50 rounded-lg p-3 mb-4">
              <p className="font-medium text-gray-900">{selectedUser.full_name || 'No name'}</p>
              <p className="text-sm text-gray-500">{selectedUser.email}</p>
            </div>
            <label className="block text-sm text-gray-700 mb-2">Reason (optional)</label>
            <textarea
              value={rejectionReason}
              onChange={e => setRejectionReason(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900 text-sm focus:outline-none focus:border-red-500 resize-none mb-4"
              rows={3}
              placeholder="Provide a reason..."
            />
            <div className="flex gap-3">
              <button
                onClick={() => { setShowRejectModal(false); setSelectedUser(null); setRejectionReason(''); }}
                className="flex-1 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-colors text-sm"
              >
                Cancel
              </button>
              <button
                onClick={handleReject}
                disabled={loading}
                className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors text-sm disabled:opacity-50"
              >
                {loading ? 'Rejecting...' : 'Reject User'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add User Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-bold text-gray-900">Add New User</h3>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-gray-600">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleAddUser} className="space-y-4">
              {[
                { label: 'Full Name *', key: 'name', type: 'text' },
                { label: 'Email *', key: 'email', type: 'email' },
                { label: 'Password *', key: 'password', type: 'password' },
              ].map(({ label, key, type }) => (
                <div key={key}>
                  <label className="block text-sm text-gray-700 mb-1">{label}</label>
                  <input
                    type={type}
                    value={newUser[key]}
                    onChange={e => setNewUser({ ...newUser, [key]: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900 text-sm focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>
              ))}
              <div>
                <label className="block text-sm text-gray-700 mb-1">Role *</label>
                <select
                  value={newUser.userType}
                  onChange={e => setNewUser({ ...newUser, userType: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900 text-sm focus:outline-none focus:border-blue-500"
                >
                  <option value="student">Student</option>
                  <option value="alumni">Alumni</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'University', key: 'university' },
                  { label: 'Grad Year', key: 'graduationYear' },
                  { label: 'Company', key: 'company' },
                  { label: 'Position', key: 'position' },
                ].map(({ label, key }) => (
                  <div key={key}>
                    <label className="block text-sm text-gray-700 mb-1">{label}</label>
                    <input
                      type="text"
                      value={newUser[key]}
                      onChange={e => setNewUser({ ...newUser, [key]: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900 text-sm focus:outline-none focus:border-blue-500"
                    />
                  </div>
                ))}
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-colors text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors text-sm disabled:opacity-50"
                >
                  {loading ? 'Creating...' : 'Add User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default UserManagement;
