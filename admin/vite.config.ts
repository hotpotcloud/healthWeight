import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 后端 FastAPI 路由自身带 /api 前缀（server/app/main.py 中 include_router(prefix="/api")），
// 因此代理 /api 到后端后不能再 rewrite，否则会变成 /api/api/xxx。
// target 使用 127.0.0.1 而非 localhost：localhost 可能优先解析到 IPv6 ::1，
// 在 8000 端口被其它服务同时监听时会打到错误进程。
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
})
