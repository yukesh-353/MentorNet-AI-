import { useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';

function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(null); // null | 'sent' | 'error'
  const [msg, setMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setStatus(null);

    try {
      // Check user exists
      const { data: user, error: userErr } = await supabase
        .from('users').select('id,email').eq('email', email.trim().toLowerCase()).maybeSingle();

      if (userErr || !user) {
        setStatus('error');
        setMsg('No account found with this email address.');
        return;
      }

      // Check for existing pending request
      const { data: existing } = await supabase
        .from('password_reset_requests')
        .select('id,status').eq('user_id', user.id).eq('status', 'pending').maybeSingle();

      if (existing) {
        setStatus('sent');
        setMsg('A reset request is already pending. Please wait for admin approval.');
        return;
      }

      // Insert reset request
      const { error: insertErr } = await supabase.from('password_reset_requests').insert({
        user_id: user.id,
        email: user.email,
        status: 'pending',
      });

      if (insertErr) throw insertErr;

      setStatus('sent');
      setMsg('Your password reset request has been sent to the admin. You will be notified once it is approved.');
    } catch (err) {
      setStatus('error');
      setMsg(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-gray-800 border border-gray-700 rounded-2xl p-8 shadow-2xl">
          <div className="text-center mb-8">
            <div className="w-14 h-14 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg">
              <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-white mb-2">Reset Password</h1>
            <p className="text-gray-400 text-sm">Submit a request — admin will set your new password</p>
          </div>

          {status === 'sent' ? (
            <div className="text-center">
              <div className="w-16 h-16 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <p className="text-green-400 font-semibold mb-2">Request Submitted!</p>
              <p className="text-gray-400 text-sm mb-6">{msg}</p>
              <Link to="/login" className="text-blue-400 hover:text-blue-300 text-sm font-medium">
                ← Back to Login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Email Address</label>
                <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                  placeholder="Enter your registered email"
                  className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
                  required />
              </div>

              {status === 'error' && (
                <div className="bg-red-900/30 border border-red-700 text-red-300 px-4 py-3 rounded-xl text-sm">
                  {msg}
                </div>
              )}

              <button type="submit" disabled={loading}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2">
                {loading
                  ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Submitting...</>
                  : 'Submit Reset Request'
                }
              </button>

              <div className="text-center pt-2">
                <Link to="/login" className="text-gray-400 hover:text-gray-300 text-sm transition-colors">
                  ← Back to Login
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default ForgotPassword;
