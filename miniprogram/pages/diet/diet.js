const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

// 四餐定义：by_meal 四个键恒存在，中文名按 docs/API.md 末尾映射
const MEALS = [
    { value: 'breakfast', label: '早餐', emoji: '🌅', from: '#FF8A5B', to: '#F97346' },
    { value: 'lunch', label: '午餐', emoji: '🍱', from: '#10B981', to: '#34D399' },
    { value: 'dinner', label: '晚餐', emoji: '🌙', from: '#8B7CF6', to: '#A78BFA' },
    { value: 'snack', label: '加餐', emoji: '🍎', from: '#4EA8DE', to: '#7CC6EE' },
];
const MEAL_VALUES = ['breakfast', 'lunch', 'dinner', 'snack'];
const MEAL_MAP = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' };
const MEAL_PILL = {
    breakfast: 'pill pill-warm',
    lunch: 'pill pill-brand',
    dinner: 'pill pill-purple',
    snack: 'pill diet-pill-blue',
};

const QUICK_FOODS = [
    { id: 1, name: '燕麦牛奶碗', calories: 350, meal: 'breakfast', label: '🥣 燕麦牛奶碗 350' },
    { id: 2, name: '鸡胸肉沙拉', calories: 420, meal: 'lunch', label: '🥗 鸡胸肉沙拉 420' },
    { id: 3, name: '无糖酸奶', calories: 160, meal: 'snack', label: '🥛 无糖酸奶 160' },
    { id: 4, name: '苹果', calories: 80, meal: 'snack', label: '🍎 苹果 80' },
];

function mealOptionsFor(value) {
    return MEALS.map(function (meal) {
        return {
            value: meal.value,
            label: meal.label,
            emoji: meal.emoji,
            cls: meal.value === value ? 'active' : '',
        };
    });
}

function percent(value, goal) {
    if (goal <= 0) {
        return 0;
    }
    return Math.max(0, Math.min(100, Math.round((value / goal) * 100)));
}

function barStyle(pct, from, to) {
    return 'width:' + pct + '%;background:linear-gradient(90deg,' + from + ',' + to + ');';
}

Page({
    data: {
        isLoading: true,
        isError: false,
        isEmpty: false,
        isReady: false,

        date: '',
        dateTitle: '今天',
        formDateText: '',

        intakeValue: '--',
        intakeText: '-- 千卡',
        remainText: '-- 千卡',
        goalText: '-- 千卡',
        ringPct: 0,
        ringStyle: 'background: conic-gradient(#E7EFEA 0% 100%);',
        ringHint: '慢慢吃，还来得及享受每一口 🌿',
        mealList: [],
        quickList: QUICK_FOODS,
        records: [],
        recordCount: 0,

        mealOptions: mealOptionsFor('breakfast'),
        formMeal: 'breakfast',
        formFoodName: '',
        formCalories: '',
        formNote: '',
        submitting: false,
        submitText: '记一口 ✨',
    },

    onLoad() {
        const date = fmt.todayStr();
        this.setData({
            date: date,
            dateTitle: '今天',
            formDateText: fmt.formatDateCN(date),
        });
    },

    onShow() {
        // 与 pages/recipe-detail「记到今天的饮食」的闭环预填约定
        const prefill = wx.getStorageSync('prefillDiet');
        if (prefill) {
            wx.removeStorageSync('prefillDiet');
            const meal = MEAL_VALUES.indexOf(prefill.meal_type) >= 0
                ? prefill.meal_type
                : 'breakfast';
            const calories = Number(prefill.calories) || 0;
            this.setData({
                formFoodName: fmt.safeString(prefill.food_name),
                formCalories: calories > 0 ? String(calories) : '',
                formMeal: meal,
                mealOptions: mealOptionsFor(meal),
            });
        }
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
        this.setData({ isLoading: true, isError: false, isEmpty: false, isReady: false });
        auth.ensureLogin()
            .then(function () {
                return api.getMe();
            })
            .then(function (user) {
                me = user;
                return api.listDietRecords({ date: that.data.date });
            })
            .then(function (res) {
                that.applyData(res, me);
            })
            .catch(function () {
                // 错误 toast 由 utils/request.js 统一处理
                that.setData({ isLoading: false, isError: true, isEmpty: false, isReady: false });
            })
            .then(function () {
                wx.stopPullDownRefresh();
            });
    },

    applyData(res, me) {
        const data = res || {};
        const items = data.items || [];
        const intake = Number(data.total_calories) || 0;
        const goal = Number(data.goal_calories)
            || (me && Number(me.daily_calorie_goal))
            || 1500;
        const pct = percent(intake, goal);
        const remain = Math.max(0, goal - intake);

        // 环形进度样式字符串在 JS 拼完整，WXML 只做 style="{{ringStyle}}" 取值
        const ringStyle = 'background: conic-gradient(#3ED6A4 0% '
            + pct + '%, #E7EFEA ' + pct + '% 100%);';

        let ringHint = '慢慢吃，还来得及享受每一口 🌿';
        if (pct >= 100) {
            ringHint = '今天已经吃够啦，明天再好好安排 🌙';
        } else if (pct >= 70) {
            ringHint = '快到目标啦，收个漂亮的尾 ✨';
        }

        const byMeal = data.by_meal || {};
        const mealList = MEALS.map(function (meal) {
            const value = Number(byMeal[meal.value]) || 0;
            return {
                key: meal.value,
                label: meal.label,
                emoji: meal.emoji,
                caloriesText: value + ' 千卡',
                barStyle: barStyle(percent(value, goal), meal.from, meal.to),
            };
        });

        const records = items.map(function (item) {
            const note = fmt.safeString(item.note);
            return {
                id: item.id,
                mealText: MEAL_MAP[item.meal_type] || '加餐',
                mealCls: MEAL_PILL[item.meal_type] || 'pill',
                foodName: fmt.safeString(item.food_name),
                caloriesText: fmt.numText(item.calories, ' 千卡'),
                noteText: note,
                hasNote: note !== '',
            };
        });

        const isToday = this.data.date === fmt.todayStr();
        this.setData({
            isLoading: false,
            isError: false,
            isReady: true,
            isEmpty: records.length === 0,
            intakeValue: String(intake),
            intakeText: intake + ' 千卡',
            remainText: remain + ' 千卡',
            goalText: goal + ' 千卡',
            ringPct: pct,
            ringStyle: ringStyle,
            ringHint: ringHint,
            mealList: mealList,
            records: records,
            recordCount: records.length,
            dateTitle: isToday ? '今天' : fmt.formatDateCN(this.data.date),
            formDateText: fmt.formatDateCN(this.data.date),
        });
    },

    selectMeal(event) {
        const value = event.currentTarget.dataset.value;
        this.setData({ formMeal: value, mealOptions: mealOptionsFor(value) });
    },

    fillQuick(event) {
        const ds = event.currentTarget.dataset;
        const meal = MEAL_VALUES.indexOf(ds.meal) >= 0 ? ds.meal : 'breakfast';
        this.setData({
            formFoodName: fmt.safeString(ds.name),
            formCalories: String(Number(ds.calories) || 0),
            formMeal: meal,
            mealOptions: mealOptionsFor(meal),
        });
        wx.showToast({ title: '填好啦，检查一下 ✨', icon: 'none' });
    },

    onFoodNameInput(event) {
        this.setData({ formFoodName: event.detail.value });
    },

    onCaloriesInput(event) {
        this.setData({ formCalories: event.detail.value });
    },

    onNoteInput(event) {
        this.setData({ formNote: event.detail.value });
    },

    onDateChange(event) {
        const date = event.detail.value;
        this.setData({
            date: date,
            formDateText: fmt.formatDateCN(date),
            dateTitle: date === fmt.todayStr() ? '今天' : fmt.formatDateCN(date),
        });
        this.loadData();
    },

    submitRecord() {
        const that = this;
        if (this.data.submitting) {
            return;
        }
        const name = fmt.safeString(this.data.formFoodName).trim();
        const calories = Number(this.data.formCalories);
        if (name === '') {
            wx.showToast({ title: '先写上吃了什么吧 🌿', icon: 'none' });
            return;
        }
        if (isNaN(calories) || calories < 0 || calories > 5000) {
            wx.showToast({ title: '热量填个 0~5000 的数就好', icon: 'none' });
            return;
        }
        this.setData({ submitting: true, submitText: '正在记…' });
        api.createDietRecord({
            meal_type: this.data.formMeal,
            food_name: name,
            calories: calories,
            recorded_date: this.data.date,
            note: fmt.safeString(this.data.formNote).trim(),
        }).then(function () {
            that.setData({
                submitting: false,
                submitText: '记一口 ✨',
                formFoodName: '',
                formCalories: '',
                formNote: '',
            });
            wx.showToast({ title: '记好啦 ✨', icon: 'none' });
            that.loadData();
        }).catch(function () {
            that.setData({ submitting: false, submitText: '记一口 ✨' });
        });
    },

    deleteRecord(event) {
        const that = this;
        const id = event.currentTarget.dataset.id;
        wx.showModal({
            title: '删掉这一口？',
            content: '删掉后这一条就不算啦，确定吗？',
            confirmText: '删掉',
            confirmColor: '#EF6461',
            success: function (res) {
                if (!res.confirm) {
                    return;
                }
                api.deleteDietRecord(id).then(function () {
                    wx.showToast({ title: '已经删掉啦', icon: 'none' });
                    that.loadData();
                }).catch(function () {
                    // 错误 toast 由 utils/request.js 统一处理
                });
            },
        });
    },
});
