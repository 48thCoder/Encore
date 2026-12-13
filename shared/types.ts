export interface User {
  id: string
  name: string
  email: string
  role: 'user' | 'admin'
}

export interface Session {
  token: string
  user: User
}
