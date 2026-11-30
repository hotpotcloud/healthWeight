// 后端 API 基础地址（与 docs/API.md 的 Base URL 一致，本值已包含 /api 前缀）
//
// 【本机联调必读】本机 8000 端口同时有两个服务在监听：
//   127.0.0.1:8000          → FastAPI(uvicorn)，即本项目后端
//   0.0.0.0:8000 / [::]:8000 → 另一个 Express 服务
// `localhost:8000` 会优先解析到 IPv6 ::1 打到 Express，返回
// {"code":404,"message":"请求的资源不存在","data":null}，导致小程序所有请求 404。
// 实测：
//   curl http://localhost:8000/api/health   → 404
//   curl http://127.0.0.1:8000/api/health  → 200 {"status":"ok","app":"health-weight","version":"0.2.0"}
// 故这里默认写 127.0.0.1 而非 localhost。若你的环境 8000 端口无此冲突，
// 可改回 'http://localhost:8000/api'。
//
// 微信开发者工具：需勾选「详情 → 本地设置 → 不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」
//                 才能访问 http 明文地址。
// 真机调试：手机上的 127.0.0.1 指向手机自身，需把地址改为电脑在局域网中的 IP，
//           例如 http://192.168.1.20:8000/api，并保证手机与电脑处于同一 Wi-Fi；
// 正式发布：需改为已备案、且在小程序后台配置为 request 合法域名的线上 HTTPS 地址。
//
// 注意：本值已含 /api，utils/api.js 中的路径不要再带 /api（如 '/recipes' 拼成 '/api/recipes'）。
const baseURL = 'http://127.0.0.1:8000/api';

module.exports = {
    baseURL: baseURL,
};
