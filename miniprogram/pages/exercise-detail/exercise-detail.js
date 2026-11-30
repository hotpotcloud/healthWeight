const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

Page({
    data: {
        viewState: 'loading',
        id: '',
        emoji: '🏃',
        title: '',
        categoryText: '',
        intensityText: '',
        durationText: '--',
        caloriesText: '--',
        description: '',
        hasDescription: false,
        keyPoints: [],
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
            this.setData({ viewState: 'error' });
            wx.stopPullDownRefresh();
            return;
        }
        this.setData({ viewState: 'loading' });
        auth.ensureLogin().then(function () {
            return api.getExercise(that.data.id);
        }).then(function (exercise) {
            if (!exercise) {
                that.setData({ viewState: 'empty' });
                return;
            }
            const description = fmt.safeString(exercise.description).trim();
            that.setData({
                viewState: 'ready',
                emoji: exercise.emoji ? exercise.emoji : '🏃',
                title: fmt.safeString(exercise.title),
                categoryText: fmt.EXERCISE_CATEGORY_MAP[exercise.category] || '运动',
                intensityText: fmt.INTENSITY_MAP[exercise.intensity] || '常规强度',
                durationText: fmt.numText(exercise.duration_min, ' 分钟'),
                caloriesText: fmt.numText(exercise.calories_burned, ' 千卡'),
                description: description,
                hasDescription: description !== '',
                keyPoints: fmt.splitLines(exercise.key_points),
            });
        }).catch(function () {
            that.setData({ viewState: 'error' });
        }).then(function () {
            wx.stopPullDownRefresh();
        });
    },
});
