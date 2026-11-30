import { useEffect, useState } from 'react'
import { Button, Layout, Menu, Typography, message } from 'antd'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { getMe } from '../api'
import { TOKEN_KEY } from '../api/client'
import type { UserOut } from '../types'

const { Sider, Header, Content } = Layout
const { Text } = Typography

const MENU_ITEMS = [
  { key: '/', label: '概览' },
  { key: '/users', label: '用户管理' },
  { key: '/recipes', label: '食谱管理' },
  { key: '/exercises', label: '运动管理' },
  { key: '/checkins', label: '打卡记录' },
]

export default function MainLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const [admin, setAdmin] = useState<UserOut | null>(null)

  useEffect(() => {
    let active = true
    getMe()
      .then((user) => {
        if (active) setAdmin(user)
      })
      .catch(() => {
        // 401 已由 client 统一清 token 并跳转登录，这里静默兜底即可
      })
    return () => {
      active = false
    }
  }, [])

  const handleLogout = () => {
    localStorage.removeItem(TOKEN_KEY)
    message.success('已退出登录')
    navigate('/login', { replace: true })
  }

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider theme="light" breakpoint="lg" collapsedWidth="0">
        <div
          style={{
            height: 56,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 600,
            fontSize: 15,
            borderBottom: '1px solid #f0f0f0',
          }}
        >
          healthWeight 运营后台
        </div>
        <Menu
          mode="inline"
          selectedKeys={[location.pathname]}
          items={MENU_ITEMS}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header
          style={{
            background: '#fff',
            padding: '0 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #f0f0f0',
          }}
        >
          <Text strong>运营后台</Text>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <Text type="secondary">运营管理员{admin ? ` · ${admin.nickname}` : ''}</Text>
            <Button onClick={handleLogout}>退出登录</Button>
          </div>
        </Header>
        <Content
          style={{
            margin: 24,
            padding: 24,
            background: '#fff',
            borderRadius: 8,
            minHeight: 280,
          }}
        >
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  )
}
