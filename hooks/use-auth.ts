// Stub — app uses useAuthContext() from lib/auth-context.tsx instead
// Kept for compatibility in case any component imports this
export function useAuth() {
  return { user: null, loading: false, error: null, isAuthenticated: false };
}
