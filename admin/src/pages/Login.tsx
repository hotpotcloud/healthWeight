import { useEffect, useState } from 'react'
import { Alert, Button, Card, Form, Input, Typography, message } from 'antd'
import { useNavigate } from 'react-router-dom'
import { adminLogin } from '../api'
import { TOKEN_KEY } from '../api/client'
import type { AdminLoginIn } from '../types'

const { Title, Text } = Typography

export default function Login() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (localStorage.getItem(TOKEN_KEY)) navigate('/', { replace: true })
  }, [navigate])

  const handleFinish = async (values: AdminLoginIn) => {
    setLoading(true)
    try {
      const data = await adminLogin(values)
      localStorage.setItem(TOKEN_KEY, data.access_token)
      message.success('登录成功')
      navigate('/', { replace: true })
    } catch (error) {
      message.error(error instanceof Error ? error.message : '登录失败，请重试')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-page">
      <Card className="login-card">
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <Title level={3} style={{ marginBottom: 4 }}>
            healthWeight 运营后台
          </Title>
          <Text type="secondary">减重陪伴打卡 · 管理端登录</Text>
        </div>
        <Alert
          type="info"
          showIcon
          message="默认账号：admin / admin123"
          style={{ marginBottom: 20 }}
        />
        <Form<AdminLoginIn>
          layout="vertical"
          requiredMark={false}
          initialValues={{ username: 'admin', password: 'admin123' }}
          onFinish={handleFinish}
        >
          <Form.Item
            label="用户名"
            name="username"
            rules={[{ required: true, message: '请输入用户名' }]}
          >
            <Input placeholder="请输入用户名" autoComplete="username" />
          </Form.Item>
          <Form.Item
            label="密码"
            name="password"
            rules={[{ required: true, message: '请输入密码' }]}
          >
            <Input.Password placeholder="请输入密码" autoComplete="current-password" />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0 }}>
            <Button type="primary" htmlType="submit" block loading={loading}>
              登录
            </Button>
          </Form.Item>
        </Form>
      </Card>
    </div>
  )
}
