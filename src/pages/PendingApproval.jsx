import { useAuth } from '../contexts/AuthContext';

function PendingApproval() {
  const { logout } = useAuth();

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-xl shadow-lg p-8 border border-gray-200 text-center">
        <div className="w-20 h-20 bg-orange-100 rounded-full flex items-center justify-center mx-auto mb-6">
          <svg className="w-10 h-10 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-3">Account Pending Approval</h1>
        <p className="text-gray-600 mb-6">
          Your registration is being reviewed by an administrator. You'll be able to log in once your account is approved.
        </p>
        <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 mb-6 text-left">
          <p className="text-sm text-orange-800">This typically takes 1–2 business days. Check your email for updates.</p>
        </div>
        <button
          onClick={logout}
          className="w-full px-4 py-2 bg-gray-700 hover:bg-gray-800 text-white rounded-lg transition-colors"
        >
          Back to Login
        </button>
      </div>
    </div>
  );
}

export default PendingApproval;
