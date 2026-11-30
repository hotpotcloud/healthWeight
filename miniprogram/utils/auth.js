// 登录态管理。页面在 onShow 中先 await/串联 ensureLogin()，再发起业务请求。
// 用模块级 loginPromise 复用同一次登录，避免 app.onLaunch 与各页面并发重复登录。

const api = require('./api.js');

let loginPromise = null;

function getToken() {
    return wx.getStorageSync('token') || '';
}

function getUser() {
    return wx.getStorageSync('user') || null;
}

function wxLoginCode() {
    return new Promise(function (resolve, reject) {
        wx.login({
            success: function (res) {
                if (res.code) {
                    resolve(res.code);
                } else {
                    reject(new Error('wx.login 未返回 code'));
                }
            },
            fail: reject,
        });
    });
}

function doLogin() {
    return wxLoginCode().then(function (code) {
        // 开发模式下后端把 code 直接映射为模拟 openid，nickname / avatar_url 可省略
        return api.wxLogin({ code: code });
    }).then(function (res) {
        if (!res || !res.access_token) {
            throw new Error('登录响应缺少 access_token');
        }
        wx.setStorageSync('token', res.access_token);
        wx.setStorageSync('user', res.user || null);
        return res;
    });
}

function ensureLogin() {
    if (getToken()) {
        return Promise.resolve(getToken());
    }
    if (!loginPromise) {
        loginPromise = doLogin().then(
            function (res) {
                loginPromise = null;
                return res.access_token;
            },
            function (err) {
                loginPromise = null;
                throw err;
            }
        );
    }
    return loginPromise;
}

function logout() {
    wx.removeStorageSync('token');
    wx.removeStorageSync('user');
    loginPromise = null;
}

function refreshUser() {
    return api.getMe().then(function (user) {
        wx.setStorageSync('user', user);
        return user;
    });
}

module.exports = {
    ensureLogin: ensureLogin,
    getToken: getToken,
    getUser: getUser,
    logout: logout,
    refreshUser: refreshUser,
};
