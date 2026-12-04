import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { apiRequest, ApiError, type AdminUser, type AuthSession } from '../lib/api'

type Status = 'loading' | 'authenticated' | 'unauthenticated'

type AuthValue = {
  status: Status
  user: AdminUser | null
  csrfToken: string | null
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading')
  const [user, setUser] = useState<AdminUser | null>(null)
  const [csrfToken, setCsrfToken] = useState<string | null>(null)

  const apply = useCallback((s: AuthSession | null) => {
    setUser(s?.user ?? null)
    setCsrfToken(s?.csrf_token ?? null)
    setStatus(s ? 'authenticated' : 'unauthenticated')
  }, [])

  const refresh = useCallback(async () => {
    try {
      apply(await apiRequest<AuthSession>('auth/me'))
    } catch (e) {
      if (e instanceof ApiError || e instanceof TypeError) apply(null)
      else throw e
    }
  }, [apply])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const login = useCallback(
    async (username: string, password: string) => {
      apply(await apiRequest<AuthSession>('auth/login', { method: 'POST', body: { username, password } }))
    },
    [apply],
  )

  const logout = useCallback(async () => {
    try {
      await apiRequest('auth/logout', { method: 'POST', csrfToken })
    } finally {
      apply(null)
    }
  }, [apply, csrfToken])

  const value = useMemo(
    () => ({ status, user, csrfToken, login, logout, refresh }),
    [status, user, csrfToken, login, logout, refresh],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
