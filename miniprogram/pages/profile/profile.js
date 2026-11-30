const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

const EMOJIS = ['🌿', '🍀', '🌸', '🐣', '🌞', '🐳', '🍑', '🧸', '🌙', '⭐', '🦊', '🐼'];

const MENU = [
    { id: 'goal', emoji: '🎯', title: '目标设定', desc: '定一个温柔的小目标', action: 'goal', dangerCls: '' },
    { id: 'fav', emoji: '💚', title: '我的收藏', desc: '喜欢的食谱都收在这儿', action: 'fav', dangerCls: '' },
    { id: 'ach', emoji: '🏅', title: '成就徽章', desc: '每一步都值得被记住', action: 'ach', dangerCls: '' },
    { id: 'report', emoji: '📊', title: '数据周报', desc: '看看这一周的小变化', action: 'report', dangerCls: '' },
    { id: 'edit', emoji: '✏️', title: '编辑资料', desc: '换个头像，改个昵称', action: 'edit', dangerCls: '' },
    { id: 'logout', emoji: '👋', title: '退出登录', desc: '下次见，记得好好吃饭', action: 'logout', dangerCls: 'prf-menu-danger' },
];

function emojiListFor(selected) {
    return EMOJIS.map(function (item) {
        return { value: item, cls: item === selected ? 'prf-emoji-on' : '' };
    });
}

// created_at 是 ISO datetime，取日期段按本地零点算「加入第几天」
function joinDays(iso) {
    const parts = fmt.safeString(iso).slice(0, 10).split('-');
    if (parts.length !== 3) {
        return 1;
    }
    const y = Number(parts[0]);
    const m = Number(parts[1]);
    const d = Number(parts[2]);
    if (isNaN(y) || isNaN(m) || isNaN(d)) {
        return 1;
    }
    const from = new Date(y, m - 1, d);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diff = Math.floor((today.getTime() - from.getTime()) / 86400000);
    return diff >= 0 ? diff + 1 : 1;
}

Page({
    data: {
        isLoading: true,
        isError: false,
        isReady: false,

        avatarEmoji: '🌿',
        nicknameText: '朋友',
        joinText: '已陪伴 1 天',
        genderLabels: fmt.GENDER_LABELS,
        statList: [],
        menuList: MENU,

        // 编辑资料弹层
        showEdit: false,
        editNickname: '',
        editHeight: '',
        editEmoji: '🌿',
        editGenderIndex: 0,
        emojiList: emojiListFor('🌿'),
        submitting: false,
        submitText: '存起来 ✨',
    },

    onLoad() {
        this._user = null;
    },

    onShow() {
        // 从目标页 / 收藏页返回后，数字要重新拉一次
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
        let me = null;
        let planData = null;
        this.setData({ isLoading: true, isError: false, isReady: false });
        auth.ensureLogin()
            .then(function () {
                return api.getMe();
            })
            .then(function (user) {
                me = user;
                return api.todayPlan();
            })
            .then(function (plan) {
                planData = plan || {};
                // 累计打卡次数不在 /plans/today 返回里，单独轻量取一次，失败不阻断整页
                return api.listCheckins({ limit: 1 }).catch(function () {
                    return null;
                });
            })
            .then(function (checkinStats) {
                that.applyData(me, planData, checkinStats || {});
            })
            .catch(function () {
                // 错误 toast 由 utils/request.js 统一处理
                that.setData({ isLoading: false, isError: true, isReady: false });
            })
            .then(function () {
                wx.stopPullDownRefresh();
            });
    },

    // 统一渲染出口：加入天数、4 宫格数值与文案都在此算好
    applyData(user, plan, checkinStats) {
        const u = user || {};
        const p = plan || {};
        const c = checkinStats || {};
        const statList = [
            { id: 'streak', value: String(Number(p.streak) || 0), label: '连续打卡 (天)' },
            { id: 'total', value: String(Number(c.total) || 0), label: '累计打卡 (次)' },
            { id: 'ach', value: String(Number(p.unlocked_achievement_count) || 0), label: '已解锁徽章' },
            { id: 'fav', value: String(Number(p.favorite_count) || 0), label: '收藏食谱' },
        ];
        const nickname = fmt.safeString(u.nickname).trim();
        this._user = u;
        this.setData({
            isLoading: false,
            isError: false,
            isReady: true,
            avatarEmoji: fmt.safeString(u.avatar_emoji).trim() || '🌿',
            nicknameText: nickname || '还没起名字',
            joinText: '已陪伴 ' + joinDays(u.created_at) + ' 天',
            statList: statList,
        });
    },

    onMenuTap(event) {
        const action = event.currentTarget.dataset.action;
        if (action === 'goal') {
            wx.navigateTo({ url: '/pages/goal/goal' });
        } else if (action === 'fav') {
            // switchTab 不支持 query，用 storage 标记；recipe.js onShow 读取的 key 即 recipeOnlyFavorites
            wx.setStorageSync('recipeOnlyFavorites', true);
            wx.switchTab({ url: '/pages/recipe/recipe' });
        } else if (action === 'ach') {
            wx.navigateTo({ url: '/pages/achievements/achievements' });
        } else if (action === 'report') {
            wx.navigateTo({ url: '/pages/report/report' });
        } else if (action === 'edit') {
            this.openEdit();
        } else if (action === 'logout') {
            this.confirmLogout();
        }
    },

    openEdit() {
        const u = this._user || {};
        const emoji = fmt.safeString(u.avatar_emoji).trim() || '🌿';
        const genderIndex = fmt.GENDER_VALUES.indexOf(fmt.safeString(u.gender));
        this.setData({
            showEdit: true,
            editNickname: fmt.safeString(u.nickname),
            editHeight: (u.height_cm === null || u.height_cm === undefined) ? '' : String(u.height_cm),
            editEmoji: emoji,
            emojiList: emojiListFor(emoji),
            editGenderIndex: genderIndex >= 0 ? genderIndex : 0,
            submitting: false,
            submitText: '存起来 ✨',
        });
    },

    closeEdit() {
        this.setData({ showEdit: false });
    },

    noop() {},

    onEditNickname(event) {
        this.setData({ editNickname: event.detail.value });
    },

    onEditHeight(event) {
        this.setData({ editHeight: event.detail.value });
    },

    onEditGender(event) {
        this.setData({ editGenderIndex: Number(event.detail.value) });
    },

    selectEmoji(event) {
        const value = event.currentTarget.dataset.value;
        this.setData({ editEmoji: value, emojiList: emojiListFor(value) });
    },

    submitEdit() {
        const that = this;
        if (this.data.submitting) {
            return;
        }
        const nickname = fmt.safeString(this.data.editNickname).trim();
        const heightStr = fmt.safeString(this.data.editHeight).trim();
        if (nickname === '') {
            wx.showToast({ title: '给自己起个名字吧 🌿', icon: 'none' });
            return;
        }
        const payload = {
            nickname: nickname,
            avatar_emoji: this.data.editEmoji,
            gender: fmt.GENDER_VALUES[this.data.editGenderIndex] || 'unknown',
        };
        if (heightStr !== '') {
            const height = Number(heightStr);
            if (isNaN(height) || height < 50 || height > 250) {
                wx.showToast({ title: '身高填个 50~250 的数就好', icon: 'none' });
                return;
            }
            payload.height_cm = height;
        }
        this.setData({ submitting: true, submitText: '正在存…' });
        api.updateMe(payload)
            .then(function (user) {
                const u = user || {};
                that._user = u;
                that.setData({
                    showEdit: false,
                    submitting: false,
                    submitText: '存起来 ✨',
                    avatarEmoji: fmt.safeString(u.avatar_emoji).trim() || '🌿',
                    nicknameText: fmt.safeString(u.nickname).trim() || '还没起名字',
                });
                wx.showToast({ title: '换好啦 ✨', icon: 'none' });
                // 同步本地缓存的用户信息，失败不打断本次保存
                auth.refreshUser().catch(function () {
                    // 忽略缓存刷新失败
                });
            })
            .catch(function () {
                // 错误 toast 由 utils/request.js 统一处理
                that.setData({ submitting: false, submitText: '存起来 ✨' });
            });
    },

    confirmLogout() {
        const that = this;
        wx.showModal({
            title: '要走了吗？',
            content: '下次见，记得好好吃饭 🌿',
            confirmText: '退出',
            confirmColor: '#EF6461',
            success: function (res) {
                if (!res.confirm) {
                    return;
                }
                auth.logout();
                // 退出后立刻重新登录并刷新本页数据（开发模式下同一 code 映射同一模拟用户）
                auth.ensureLogin()
                    .then(function () {
                        wx.showToast({ title: '重新登录好啦 ✨', icon: 'none' });
                        that.loadData();
                    })
                    .catch(function () {
                        // 登录失败提示由 utils/request.js 统一处理
                        that.setData({ isLoading: false, isError: true, isReady: false });
                    });
            },
        });
    },
});
