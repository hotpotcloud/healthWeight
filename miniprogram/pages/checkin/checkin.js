const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

Page({
    data: {
        viewState: 'loading',
        streak: 0,
        todayChecked: false,
        total: 0,
        list: [],
        moodList: fmt.MOOD_LIST,
        form: {
            mood: '',
            weight: '',
            dietNote: '',
            exerciseNote: '',
            date: '',
        },
        submitting: false,
    },

    onLoad() {
        this.setData({ 'form.date': fmt.todayStr() });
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
            return api.listCheckins({ limit: 100 });
        }).then(function (res) {
            const data = res || {};
            const items = data.items || [];
            that.setData({
                viewState: items.length === 0 ? 'empty' : 'ready',
                streak: data.streak || 0,
                todayChecked: !!data.today_checked,
                total: data.total || items.length,
                list: items.map(function (item) {
                    const hasWeight = item.weight_kg !== null && item.weight_kg !== undefined;
                    return {
                        id: item.id,
                        dateText: fmt.formatDateCN(item.checkin_date),
                        moodText: fmt.MOOD_MAP[item.mood] || '未记录',
                        moodEmoji: fmt.MOOD_EMOJI[item.mood] || '📝',
                        weightText: hasWeight ? fmt.kgText(item.weight_kg) + ' kg' : '未记录体重',
                        dietNote: fmt.safeString(item.diet_note),
                        exerciseNote: fmt.safeString(item.exercise_note),
                    };
                }),
            });
        }).catch(function () {
            that.setData({ viewState: 'error' });
        }).then(function () {
            wx.stopPullDownRefresh();
        });
    },

    selectMood(event) {
        this.setData({ 'form.mood': event.currentTarget.dataset.value });
    },

    onWeightInput(event) {
        this.setData({ 'form.weight': event.detail.value });
    },

    onDietInput(event) {
        this.setData({ 'form.dietNote': event.detail.value });
    },

    onExerciseInput(event) {
        this.setData({ 'form.exerciseNote': event.detail.value });
    },

    submitCheckin() {
        const that = this;
        const mood = this.data.form.mood;
        const weightStr = fmt.safeString(this.data.form.weight).trim();
        const dietNote = fmt.safeString(this.data.form.dietNote).trim();
        const exerciseNote = fmt.safeString(this.data.form.exerciseNote).trim();

        if (mood === '' && weightStr === '' && dietNote === '' && exerciseNote === '') {
            wx.showToast({ title: '请选择心情或填写内容', icon: 'none' });
            return;
        }

        const payload = { checkin_date: this.data.form.date || fmt.todayStr() };
        if (mood !== '') {
            payload.mood = mood;
        }
        if (weightStr !== '') {
            const weight = Number(weightStr);
            if (isNaN(weight) || weight < 20 || weight > 400) {
                wx.showToast({ title: '请输入 20-400 之间的体重', icon: 'none' });
                return;
            }
            payload.weight_kg = weight;
        }
        if (dietNote !== '') {
            payload.diet_note = dietNote;
        }
        if (exerciseNote !== '') {
            payload.exercise_note = exerciseNote;
        }

        this.setData({ submitting: true });
        api.createCheckin(payload).then(function () {
            wx.showToast({ title: '打卡成功', icon: 'success' });
            that.setData({
                'form.mood': '',
                'form.weight': '',
                'form.dietNote': '',
                'form.exerciseNote': '',
            });
            that.loadData();
        }).catch(function () {
            // 失败提示由 request 统一处理
        }).then(function () {
            that.setData({ submitting: false });
        });
    },

    confirmDelete(event) {
        const that = this;
        const id = event.currentTarget.dataset.id;
        wx.showModal({
            title: '删除打卡',
            content: '确定删除这条打卡记录吗？删除后无法恢复。',
            confirmColor: '#dc2626',
            success: function (res) {
                if (!res.confirm) {
                    return;
                }
                api.deleteCheckin(id).then(function () {
                    wx.showToast({ title: '已删除', icon: 'success' });
                    that.loadData();
                }).catch(function () {
                    // 失败提示由 request 统一处理
                });
            },
        });
    },
});
