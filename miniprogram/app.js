const auth = require('./utils/auth.js');

App({
    globalData: {
        appName: '轻减 · 减重陪伴',
    },

    onLaunch() {
        // 不阻塞页面渲染：后台触发登录。
        // 各页面在 onShow 中同样调用 ensureLogin()，内部会复用同一次登录，不会重复发起。
        auth.ensureLogin().catch(function () {
            // 登录失败由页面再次尝试并展示 error 态
        });
    },
});
