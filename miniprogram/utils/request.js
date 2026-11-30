// Promise 化的 wx.request 封装。
// 统一签名：get / post / put / del(path, data, options)
//   - get / del 的 data 会拼接为 query string
//   - post / put 的 data 作为 JSON 请求体
//   - options 支持 header / timeout / silentError

const config = require('./config.js');

function buildQuery(data) {
    if (!data) {
        return '';
    }
    const parts = [];
    Object.keys(data).forEach(function (key) {
        const value = data[key];
        if (value === undefined || value === null || value === '') {
            return;
        }
        parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(value)));
    });
    if (parts.length === 0) {
        return '';
    }
    return '?' + parts.join('&');
}

function pickErrorMessage(res) {
    const fallback = '请求失败（' + res.statusCode + '）';
    if (res.data && typeof res.data === 'object') {
        const detail = res.data.detail;
        if (typeof detail === 'string' && detail !== '') {
            return detail;
        }
        // FastAPI 参数校验失败（422）时 detail 是数组，取第一条错误消息
        if (Array.isArray(detail) && detail.length > 0 && detail[0]) {
            const first = detail[0];
            if (typeof first.msg === 'string' && first.msg !== '') {
                return first.msg;
            }
        }
    }
    return fallback;
}

function doRequest(method, path, data, options, queryMode) {
    const opts = options || {};
    const token = wx.getStorageSync('token');
    const header = Object.assign(
        { 'Content-Type': 'application/json' },
        opts.header || {}
    );
    if (token) {
        header.Authorization = 'Bearer ' + token;
    }

    let url = config.baseURL + path;
    let body = data;
    if (queryMode) {
        url += buildQuery(data);
        body = undefined;
    }

    return new Promise(function (resolve, reject) {
        wx.request({
            url: url,
            method: method,
            data: body,
            header: header,
            timeout: opts.timeout || 15000,
            success: function (res) {
                const status = res.statusCode;
                if (status === 401) {
                    // 登录态失效：清理本地凭证，提示后交给页面兜底
                    wx.removeStorageSync('token');
                    wx.removeStorageSync('user');
                    if (!opts.silentError) {
                        wx.showToast({ title: '登录已过期，请重试', icon: 'none' });
                    }
                    reject(res);
                    return;
                }
                if (status >= 200 && status < 300) {
                    // 204 No Content 时 res.data 为空串
                    const payload = res.data;
                    resolve(payload === '' || payload === undefined ? null : payload);
                    return;
                }
                if (!opts.silentError) {
                    wx.showToast({ title: pickErrorMessage(res), icon: 'none' });
                }
                reject(res);
            },
            fail: function (err) {
                if (!opts.silentError) {
                    wx.showToast({ title: '网络异常，请检查连接', icon: 'none' });
                }
                reject(err);
            },
        });
    });
}

function get(path, data, options) {
    return doRequest('GET', path, data, options, true);
}

function post(path, data, options) {
    return doRequest('POST', path, data, options, false);
}

function put(path, data, options) {
    return doRequest('PUT', path, data, options, false);
}

function del(path, data, options) {
    return doRequest('DELETE', path, data, options, true);
}

module.exports = {
    get: get,
    post: post,
    put: put,
    del: del,
    buildQuery: buildQuery,
};
