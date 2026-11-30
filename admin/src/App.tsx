import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { TOKEN_KEY } from './api/client'
import MainLayout from './layouts/MainLayout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Users from './pages/Users'
import Recipes from './pages/Recipes'
import Exercises from './pages/Exercises'
import Checkins from './pages/Checkins'

/** 未登录时统一重定向到 /login */
function RequireAuth({ children }: { children: ReactNode }) {
  if (!localStorage.getItem(TOKEN_KEY)) {
    return <Navigate to="/login" replace />
  }
  return <>{children}</>
}

export default function App() {
  // 订阅 location，确保每次导航后守卫重新读取 localStorage 中的 token
  const location = useLocation()

  return (
    <Routes location={location}>
      <Route path="/login" element={<Login />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <MainLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="users" element={<Users />} />
        <Route path="recipes" element={<Recipes />} />
        <Route path="exercises" element={<Exercises />} />
        <Route path="checkins" element={<Checkins />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
