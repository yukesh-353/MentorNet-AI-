// Compatibility shim - redirects to the real AuthContext
import { useAuth, AuthProvider } from './AuthContext';

export const useIsolatedAuth = useAuth;
export const IsolatedAuthProvider = AuthProvider;
export default null;
