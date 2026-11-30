const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

Page({
    data: {
        isLoading: true,
        isError: false,
        isEmpty: false,
        isReady: false,

        id: '',
        emoji: '🏃',
        title: '',
        categoryText: '运动',
        intensityText: '常规强度',
        durationValue: '--',
        burnValue: '--',
        durationMin: 0,
        burned: 0,
        description: '',
        hasDescription: false,
        keyPoints: [],
        noKeyPoints: true,
    },

    onLoad(options) {
        this.setData({ id: options.id || '' });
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
        if (!this.data.id) {
            this.setData({ isLoading: false, isError: true, isEmpty: false, isReady: false });
            wx.stopPullDownRefresh();
            return;
        }
        this.setData({ isLoading: true, isError: false, isEmpty: false, isReady: false });
        auth.ensureLogin()
            .then(function () {
                return api.getExercise(that.data.id);
            })
            .then(function (exercise) {
                if (!exercise) {
                    that.setData({ isLoading: false, isError: false, isEmpty: true, isReady: false });
                    return;
                }
                that.applyExercise(exercise);
            })
            .catch(function () {
                // 错误 toast 由 utils/request.js 统一处理
                that.setData({ isLoading: false, isError: true, isEmpty: false, isReady: false });
            })
            .then(function () {
                wx.stopPullDownRefresh();
            });
    },

    applyExercise(exercise) {
        // 多行要点在 JS 拆成数组并算好序号，WXML 只做 wx:for 取值
        const keyPoints = fmt.splitLines(exercise.key_points).map(function (line, index) {
            return { id: line.id, text: line.text, no: index + 1 };
        });
        const description = fmt.safeString(exercise.description).trim();

        this.setData({
            isLoading: false,
            isError: false,
            isEmpty: false,
            isReady: true,
            emoji: exercise.emoji ? exercise.emoji : '🏃',
            title: fmt.safeString(exercise.title),
            categoryText: fmt.EXERCISE_CATEGORY_MAP[exercise.category] || '运动',
            intensityText: fmt.INTENSITY_MAP[exercise.intensity] || '常规强度',
            durationValue: fmt.numText(exercise.duration_min, ''),
            burnValue: fmt.numText(exercise.calories_burned, ''),
            durationMin: Number(exercise.duration_min) || 0,
            burned: Number(exercise.calories_burned) || 0,
            description: description,
            hasDescription: description !== '',
            keyPoints: keyPoints,
            noKeyPoints: keyPoints.length === 0,
        });
    },

    goLog() {
        // 与 pages/exercise-log 的跨页预填约定：目标页 onShow 读取并清除
        wx.setStorageSync('prefillExercise', {
            name: this.data.title,
            duration_min: this.data.durationMin,
            calories_burned: this.data.burned,
        });
        wx.navigateTo({ url: '/pages/exercise-log/exercise-log' });
    },
});
