const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

// 按 condition_type 分组的温和说明，与后端 services.py 内置成就定义对应
const CONDITION_META = {
    weight_count: { emoji: '⚖️', title: '体重记录', unit: '次', desc: '记下体重，看见身体每一点细微的变化 🌿' },
    checkin_count: { emoji: '📅', title: '每日打卡', unit: '次', desc: '每天来打个卡，把日子轻轻串起来 ✨' },
    diet_count: { emoji: '🥗', title: '好好吃饭', unit: '次', desc: '认真记下每一餐，也是在照顾自己 🍽️' },
    exercise_count: { emoji: '🏃', title: '动起来', unit: '次', desc: '动一动，身体会慢慢谢谢你 💪' },
    streak: { emoji: '🔥', title: '连续坚持', unit: '天', desc: '连续打卡，让坚持慢慢长成习惯 🔥' },
    lost_weight: { emoji: '🍃', title: '轻盈蜕变', unit: '公斤', desc: '和起点比一比，轻盈会自己出现 🍃' },
};
const DEFAULT_META = { emoji: '🌱', title: '一路成长', unit: '', desc: '一点一点往前走，徽章会自己来 🌱' };

function percent(unlocked, total) {
    if (total <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round((unlocked / total) * 100)));
}

function heroHint(unlocked, total) {
    if (total <= 0) return '徽章正在路上，先去打个卡吧 🌱';
    if (unlocked === 0) return '第一枚徽章，就从今天开始 🌱';
    if (unlocked >= total) return '全部集齐啦，这一路真的很棒 ✨';
    if (unlocked * 2 >= total) return '已经过半啦，剩下的慢慢来 ✨';
    return '已经很棒了，再走一步就好 🌿';
}

function truncate(text, max) {
    const s = fmt.safeString(text);
    return s.length > max ? s.slice(0, max) + '…' : s;
}

// 单枚徽章的所有展示文案 / class / 弹层内容都在 JS 里算好
function buildBadge(item, index) {
    const meta = CONDITION_META[item.condition_type] || DEFAULT_META;
    const unlocked = !!item.unlocked;
    const emoji = item.emoji ? item.emoji : '🏅';
    const threshold = Number(item.threshold) || 0;
    const targetText = '解锁目标：' + threshold + ' ' + meta.unit;
    const modalContent = fmt.safeString(item.description)
        + '\n\n' + (unlocked ? '这枚徽章已经属于你啦 ✨' : '再往前一点点，就能解锁 🌱')
        + '\n' + targetText;
    return {
        id: item.id,
        code: fmt.safeString(item.code),
        title: fmt.safeString(item.title),
        displayEmoji: unlocked ? emoji : '🔒',
        descText: truncate(item.description, 14),
        cls: (unlocked ? 'ach-badge ach-badge-on' : 'ach-badge ach-badge-off')
            + ((index + 1) % 3 === 0 ? ' ach-badge-last' : ''),
        statusText: unlocked ? '已解锁' : '待解锁',
        modalTitle: emoji + ' ' + fmt.safeString(item.title),
        modalContent: modalContent,
    };
}

function buildGroups(items) {
    const seen = {};
    const groups = [];
    items.forEach(function (item) {
        const type = fmt.safeString(item.condition_type);
        if (seen[type]) {
            return;
        }
        seen[type] = true;
        const meta = CONDITION_META[type] || DEFAULT_META;
        groups.push({
            key: type,
            emoji: meta.emoji,
            title: meta.title,
            desc: meta.desc,
        });
    });
    return groups;
}

Page({
    data: {
        isLoading: true,
        isError: false,
        isEmpty: false,
        isReady: false,

        unlockedCount: 0,
        total: 0,
        progressText: '0 / 0',
        progressStyle: 'width:0%;',
        heroHintText: '徽章正在路上，先去打个卡吧 🌱',
        badgeCountText: '共 0 枚徽章',
        badgeList: [],
        groups: [],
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
        this.setData({ isLoading: true, isError: false, isEmpty: false, isReady: false });
        auth.ensureLogin()
            .then(function () {
                return api.listAchievements();
            })
            .then(function (res) {
                that.applyData(res || {});
            })
            .catch(function () {
                // 错误 toast 由 utils/request.js 统一处理
                that.setData({ isLoading: false, isError: true, isEmpty: false, isReady: false });
            })
            .then(function () {
                wx.stopPullDownRefresh();
            });
    },

    applyData(data) {
        const items = data.items || [];
        const total = Number(data.total) || items.length;
        const unlocked = Number(data.unlocked_count) || 0;
        const pct = percent(unlocked, total);
        this.setData({
            isLoading: false,
            isError: false,
            isReady: total > 0,
            isEmpty: total === 0,
            unlockedCount: unlocked,
            total: total,
            progressText: unlocked + ' / ' + total,
            progressStyle: 'width:' + pct + '%;',
            heroHintText: heroHint(unlocked, total),
            badgeCountText: '共 ' + total + ' 枚徽章',
            badgeList: items.map(buildBadge),
            groups: buildGroups(items),
        });
    },

    showBadge(event) {
        const index = Number(event.currentTarget.dataset.index);
        const badge = this.data.badgeList[index];
        if (!badge) {
            return;
        }
        wx.showModal({
            title: badge.modalTitle,
            content: badge.modalContent,
            showCancel: false,
            confirmText: '知道啦',
            confirmColor: '#8B7CF6',
        });
    },

    goCheckin() {
        wx.switchTab({ url: '/pages/checkin/checkin' });
    },
});
