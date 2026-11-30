const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

Page({
    data: {
        viewState: 'loading',
        genderLabels: fmt.GENDER_LABELS,
        genderIndex: 0,
        genderText: '保密',
        nicknameText: '',
        heightText: '--',
        targetText: '--',
        createdAtText: '',
        total: 0,
        streak: 0,
        todayChecked: false,
        form: {
            nickname: '',
            gender: 'unknown',
            heightCm: '',
            targetWeightKg: '',
        },
        submitting: false,
    },

    onShow() {
        this.loadData();
    },

    onPullDownRefresh() {
        this.loadData();
    },

    handleRetry() {
        this.loadData();
    },

    loadData() {
        const that = this;
        this.setData({ viewState: 'loading' });
        auth.ensureLogin().then(function () {
            return Promise.all([
                api.getMe(),
                api.listCheckins({ limit: 1 }),
            ]);
        }).then(function (results) {
            const user = results[0] || {};
            const stats = results[1] || {};
            const genderIndex = fmt.GENDER_VALUES.indexOf(user.gender);
            const gender = genderIndex >= 0 ? user.gender : 'unknown';
            that.setData({
                viewState: user && user.id ? 'ready' : 'empty',
                nicknameText: fmt.safeString(user.nickname) || '未设置昵称',
                genderText: fmt.GENDER_MAP[gender] || '保密',
                heightText: fmt.numText(user.height_cm, ' cm'),
                targetText: fmt.kgText(user.target_weight_kg),
                createdAtText: fmt.safeString(user.created_at).slice(0, 10),
                total: stats.total || 0,
                streak: stats.streak || 0,
                todayChecked: !!stats.today_checked,
                genderIndex: genderIndex >= 0 ? genderIndex : 0,
                form: {
                    nickname: fmt.safeString(user.nickname),
                    gender: gender,
                    heightCm: user.height_cm === null || user.height_cm === undefined ? '' : String(user.height_cm),
                    targetWeightKg: user.target_weight_kg === null || user.target_weight_kg === undefined ? '' : String(user.target_weight_kg),
                },
            });
        }).catch(function () {
            that.setData({ viewState: 'error' });
        }).then(function () {
            wx.stopPullDownRefresh();
        });
    },

    onNicknameInput(event) {
        this.setData({ 'form.nickname': event.detail.value });
    },

    onHeightInput(event) {
        this.setData({ 'form.heightCm': event.detail.value });
    },

    onTargetInput(event) {
        this.setData({ 'form.targetWeightKg': event.detail.value });
    },

    onGenderChange(event) {
        const index = Number(event.detail.value);
        this.setData({
            genderIndex: index,
            'form.gender': fmt.GENDER_VALUES[index] || 'unknown',
        });
    },

    submitProfile() {
        const that = this;
        const nickname = fmt.safeString(this.data.form.nickname).trim();
        const heightStr = fmt.safeString(this.data.form.heightCm).trim();
        const targetStr = fmt.safeString(this.data.form.targetWeightKg).trim();

        const payload = { gender: this.data.form.gender };
        if (nickname !== '') {
            payload.nickname = nickname;
        }
        if (heightStr !== '') {
            const height = Number(heightStr);
            if (isNaN(height) || height < 50 || height > 250) {
                wx.showToast({ title: '请输入 50-250 之间的身高', icon: 'none' });
                return;
            }
            payload.height_cm = height;
        }
        if (targetStr !== '') {
            const target = Number(targetStr);
            if (isNaN(target) || target < 20 || target > 400) {
                wx.showToast({ title: '请输入 20-400 之间的目标体重', icon: 'none' });
                return;
            }
            payload.target_weight_kg = target;
        }

        this.setData({ submitting: true });
        api.updateMe(payload).then(function () {
            wx.showToast({ title: '保存成功', icon: 'success' });
            // 刷新本地缓存的用户信息，失败不阻断本次保存结果
            auth.refreshUser().catch(function () {
                // 忽略缓存刷新失败
            });
            that.loadData();
        }).catch(function () {
            // 失败提示由 request 统一处理
        }).then(function () {
            that.setData({ submitting: false });
        });
    },

    confirmLogout() {
        const that = this;
        wx.showModal({
            title: '退出登录',
            content: '将清除当前登录状态并重新登录，确定继续吗？',
            success: function (res) {
                if (!res.confirm) {
                    return;
                }
                auth.logout();
                auth.ensureLogin().then(function () {
                    wx.showToast({ title: '已重新登录', icon: 'success' });
                    that.loadData();
                }).catch(function () {
                    that.setData({ viewState: 'error' });
                });
            },
        });
    },
});
