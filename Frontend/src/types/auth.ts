export type UserRole = 'user' | 'admin'

export type AuthMode = 'login' | 'register'

export interface AuthUser {
  id: string
  username: string
  role?: UserRole
}

export interface LoginResponse {
  token: string
  user: AuthUser
}

export interface RegisterResponse {
  message: string
  user: AuthUser
}

export interface AuthCredentials {
  username: string
  password: string
}
