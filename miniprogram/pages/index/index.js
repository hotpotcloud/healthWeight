// 轻减 · 首页
// 只拉取 /plans/today（v0.2.0 聚合）；所有展示文案、枚举中文、样式字符串在此算好放进 data，
// WXML 只做简单取值与 wx:if / wx:for。Promise 链，不用 async/await。
const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

// 餐次标签配色：全局 pill 组合 + 私有蓝（加餐），拼好放进 data 供 WXML 直接取
const MEAL_PILL = {
    breakfast: 'pill pill-warm',
    lunch: 'pill pill-brand',
    dinner: 'pill pill-purple',
    snack: 'pill idx-meal-pill-blue',
};

// null / 未设定 -> ''，便于在 JS 里判断是否拼进 Hero 说明文案
function kgUnit(value) {
    if (value === undefined || value === null || value === '') return '';
    const n = Number(value);
    if (isNaN(n)) return '';
    return n.toFixed(1) + ' kg';
}

function clampPct(value) {
    const n = Number(value) || 0;
    return Math.max(0, Math.min(100, Math.round(n)));
}

Page({
    data: {
        isLoading: true,
        isError: false,
        isReady: false,

        greeting: '',
        dateText: '',
        nickname: '',
        headHint: '新的一天，慢慢来就好 🌿',
        avatarEmoji: '🌿',

        weightText: '--',
        heroSubText: '',
        streakText: '',
        goalPercentText: '目标完成 0%',
        goalFillStyle: 'width:0%;',

        ringStyle: 'background: conic-gradient(#3ED6A4 0% 0%, #E7EFEA 0% 100%);',
        ringValue: '0',
        intakeText: '0 千卡',
        goalText: '-- 千卡',
        burnText: '0 千卡',
        energyHint: '',

        checkinTaskCls: '',
        checkinEmoji: '📝',
        checkinTaskText: '去打卡',
        checkinTaskHint: '花 10 秒就好',

        mealList: [],
        exerciseList: [],
        hasExercises: false,

        dailyTip: '慢慢来，比较快 🌿',

        achievementText: '0 枚',
        favoriteText: '0 份',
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
        this.setData({ isLoading: true, isError: false, isReady: false });
        auth.ensureLogin()
            .then(function () {
                return api.todayPlan();
            })
            .then(function (plan) {
                that.applyPlan(plan || {});
            })
            .catch(function () {
                // 错误 toast 由 utils/request.js 统一处理，页面只负责状态
                that.setData({ isLoading: false, isError: true, isReady: false });
            })
            .then(function () {
                wx.stopPullDownRefresh();
            });
    },

    applyPlan(plan) {
        const user = plan.user || {};
        const gp = plan.goal_progress || {};
        const recipes = plan.recipes || {};

        // 品牌头：问候 / 日期 / 昵称 / emoji 头像
        const greeting = fmt.greeting();
        const dateText = fmt.formatDateCN(plan.date);
        const nickname = fmt.safeString(user.nickname) || '朋友';
        const avatarEmoji = fmt.safeString(user.avatar_emoji) || '🌿';

        // Hero：当前体重巨型数字 + 已减 / 距目标 + 目标进度条
        const weightText = fmt.kgText(plan.latest_weight_kg);
        const lostText = kgUnit(gp.lost_kg);
        const remainText = kgUnit(gp.remaining_kg);
        let heroSubText;
        if (lostText !== '' && remainText !== '') {
            heroSubText = '已经减了 ' + lostText + ' · 离目标还有 ' + remainText;
        } else if (lostText !== '') {
            heroSubText = '已经减了 ' + lostText + '，继续加油 🌿';
        } else if (remainText !== '') {
            heroSubText = '离目标还有 ' + remainText + '，慢慢来 🌿';
        } else {
            heroSubText = '先记一次体重，看看身体的变化吧 🌿';
        }
        const goalPct = clampPct(gp.percent);
        const goalPercentText = '目标完成 ' + goalPct + '%';
        const goalFillStyle = 'width:' + goalPct + '%;';
        const streak = Number(plan.streak) || 0;
        const streakText = streak > 0 ? '🔥 连续 ' + streak + ' 天' : '🌱 从今天开始';

        // 今日能量：摄入 / 目标 / 消耗 + conic-gradient 环形进度
        const intake = Number(plan.today_intake) || 0;
        const burn = Number(plan.today_burn) || 0;
        let goal = Number(plan.daily_calorie_goal)
            || Number(user.daily_calorie_goal) || 0;
        if (goal <= 0) {
            goal = 1500;
        }
        const energyPct = clampPct((intake / goal) * 100);
        const ringStyle = 'background: conic-gradient(#3ED6A4 0% '
            + energyPct + '%, #E7EFEA ' + energyPct + '% 100%);';
        const remain = Math.max(0, goal - intake);
        let energyHint;
        if (intake === 0) {
            energyHint = '还没开动，好好吃第一餐吧 🌿';
        } else if (intake >= goal) {
            energyHint = '今天已经吃够啦，动一动更舒服 🌙';
        } else {
            energyHint = '离今日目标还有 ' + remain + ' 千卡，稳稳的 🌿';
        }

        // 今日任务：打卡完成态（勾 + 淡绿底）
        const todayChecked = !!plan.today_checked;
        const checkinTaskCls = todayChecked ? 'idx-task-done' : '';
        const checkinEmoji = todayChecked ? '✓' : '📝';
        const checkinTaskText = todayChecked ? '已打卡' : '去打卡';
        const checkinTaskHint = todayChecked ? '今天很棒 ✨' : '花 10 秒就好';

        // 三餐推荐：四个键都处理 null，空态给温和文案与行动引导
        const mealList = fmt.RECIPE_CATEGORY_LIST.map(function (cat) {
            const recipe = recipes[cat.value] || null;
            const labelCls = MEAL_PILL[cat.value] || 'pill';
            if (recipe) {
                return {
                    key: cat.value,
                    label: cat.label,
                    labelCls: labelCls,
                    id: recipe.id,
                    emoji: fmt.safeString(recipe.emoji) || '🍽️',
                    title: fmt.safeString(recipe.title),
                    caloriesText: fmt.numText(recipe.calories, ' 千卡'),
                    ctaText: '看看做法 ›',
                    cardCls: '',
                };
            }
            return {
                key: cat.value,
                label: cat.label,
                labelCls: labelCls,
                id: '',
                emoji: cat.emoji,
                title: '今天还没安排',
                caloriesText: '去挑一份喜欢的吧',
                ctaText: '去逛逛 ›',
                cardCls: 'idx-meal-card-empty',
            };
        });

        // 运动建议：元信息（时长 · 消耗）+ 分类标签
        const exercises = plan.exercises || [];
        const exerciseList = exercises.map(function (item) {
            return {
                id: item.id,
                emoji: fmt.safeString(item.emoji) || '🏃',
                title: fmt.safeString(item.title),
                metaText: (fmt.INTENSITY_MAP[item.intensity] || '常规强度')
                    + ' · ' + fmt.numText(item.duration_min, ' 分钟')
                    + ' · 约 ' + fmt.numText(item.calories_burned, ' 千卡'),
                categoryText: fmt.EXERCISE_CATEGORY_MAP[item.category] || '运动',
            };
        });

        const dailyTip = fmt.safeString(plan.daily_tip) || '慢慢来，比较快 🌿';
        const achievementText = (Number(plan.unlocked_achievement_count) || 0) + ' 枚';
        const favoriteText = (Number(plan.favorite_count) || 0) + ' 份';

        this.setData({
            isLoading: false,
            isError: false,
            isReady: true,

            greeting: greeting,
            dateText: dateText,
            nickname: nickname,
            avatarEmoji: avatarEmoji,

            weightText: weightText,
            heroSubText: heroSubText,
            streakText: streakText,
            goalPercentText: goalPercentText,
            goalFillStyle: goalFillStyle,

            ringStyle: ringStyle,
            ringValue: String(intake),
            intakeText: intake + ' 千卡',
            goalText: goal + ' 千卡',
            burnText: burn + ' 千卡',
            energyHint: energyHint,

            checkinTaskCls: checkinTaskCls,
            checkinEmoji: checkinEmoji,
            checkinTaskText: checkinTaskText,
            checkinTaskHint: checkinTaskHint,

            mealList: mealList,
            exerciseList: exerciseList,
            hasExercises: exerciseList.length > 0,

            dailyTip: dailyTip,
            achievementText: achievementText,
            favoriteText: favoriteText,
        });
    },

    goCheckin() {
        wx.switchTab({ url: '/pages/checkin/checkin' });
    },

    goDiet() {
        wx.navigateTo({ url: '/pages/diet/diet' });
    },

    goExerciseLog() {
        wx.navigateTo({ url: '/pages/exercise-log/exercise-log' });
    },

    goRecipe(event) {
        const id = event.currentTarget.dataset.id;
        if (id === '' || id === undefined || id === null) {
            wx.switchTab({ url: '/pages/recipe/recipe' });
            return;
        }
        wx.navigateTo({ url: '/pages/recipe-detail/recipe-detail?id=' + id });
    },

    goExercise(event) {
        const id = event.currentTarget.dataset.id;
        if (id === '' || id === undefined || id === null) {
            return;
        }
        wx.navigateTo({ url: '/pages/exercise-detail/exercise-detail?id=' + id });
    },

    goRecipeList() {
        wx.switchTab({ url: '/pages/recipe/recipe' });
    },

    goAchievements() {
        wx.navigateTo({ url: '/pages/achievements/achievements' });
    },

    goFavorites() {
        // switchTab 不支持 query，用 storage 约定，由 pages/recipe 的 onShow 读取并清除
        wx.setStorageSync('recipeOnlyFavorites', true);
        wx.switchTab({ url: '/pages/recipe/recipe' });
    },

    goReport() {
        wx.navigateTo({ url: '/pages/report/report' });
    },
});
