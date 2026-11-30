const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

Page({
    data: {
        isLoading: true,
        isError: false,
        isEmpty: false,
        isReady: false,

        date: '',
        dateTitle: '今天',
        formDateText: '',

        burnedValue: '0',
        minutesValue: '0',
        recordCount: 0,
        encourageText: '动一动，今天会从这里开始变好 🌱',

        recommendList: [],
        noRecommend: true,

        formName: '',
        formDuration: '',
        formBurned: '',
        formNote: '',
        submitting: false,
        submitText: '记一次运动 💪',

        records: [],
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
        // 与 pages/exercise-detail「记一次运动」的跨页预填约定
        const prefill = wx.getStorageSync('prefillExercise');
        if (prefill) {
            wx.removeStorageSync('prefillExercise');
            this.setData({
                formName: fmt.safeString(prefill.name),
                formDuration: String(Number(prefill.duration_min) || 0),
                formBurned: String(Number(prefill.calories_burned) || 0),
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
        let recordsRes = null;
        this.setData({ isLoading: true, isError: false, isEmpty: false, isReady: false });
        auth.ensureLogin()
            .then(function () {
                return api.listExerciseRecords({ date: that.data.date });
            })
            .then(function (res) {
                recordsRes = res;
                // 推荐运动拉取失败不影响当天记录展示
                return api.listExercises({ published_only: true, limit: 10 })
                    .catch(function () { return { items: [] }; });
            })
            .then(function (exRes) {
                that.applyData(recordsRes, exRes);
            })
            .catch(function () {
                // 错误 toast 由 utils/request.js 统一处理
                that.setData({ isLoading: false, isError: true, isEmpty: false, isReady: false });
            })
            .then(function () {
                wx.stopPullDownRefresh();
            });
    },

    applyData(res, exRes) {
        const data = res || {};
        const items = data.items || [];
        const burned = Number(data.total_burned) || 0;
        const minutes = Number(data.total_minutes) || 0;

        const encourageText = items.length === 0
            ? '动一动，今天会从这里开始变好 🌱'
            : '已经很棒了，再走一步 💪';

        // 推荐取前 6 个，点击时通过 dataset 预填表单
        const recommendList = ((exRes && exRes.items) || []).slice(0, 6).map(function (item) {
            return {
                id: item.id,
                emoji: item.emoji ? item.emoji : '🏃',
                label: fmt.safeString(item.title) + ' · ' + fmt.numText(item.duration_min, ' 分钟'),
                name: fmt.safeString(item.title),
                duration: Number(item.duration_min) || 0,
                burned: Number(item.calories_burned) || 0,
            };
        });

        const records = items.map(function (item) {
            const note = fmt.safeString(item.note);
            return {
                id: item.id,
                name: fmt.safeString(item.exercise_name),
                durationText: fmt.numText(item.duration_min, ' 分钟'),
                burnedText: '约 ' + fmt.numText(item.calories_burned, ' 千卡'),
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
            burnedValue: String(burned),
            minutesValue: String(minutes),
            recordCount: records.length,
            encourageText: encourageText,
            recommendList: recommendList,
            noRecommend: recommendList.length === 0,
            records: records,
            dateTitle: isToday ? '今天' : fmt.formatDateCN(this.data.date),
            formDateText: fmt.formatDateCN(this.data.date),
        });
    },

    fillRecommend(event) {
        const ds = event.currentTarget.dataset;
        this.setData({
            formName: fmt.safeString(ds.name),
            formDuration: String(Number(ds.duration) || 0),
            formBurned: String(Number(ds.burned) || 0),
        });
        wx.showToast({ title: '填好啦，检查一下 ✨', icon: 'none' });
    },

    onNameInput(event) {
        this.setData({ formName: event.detail.value });
    },

    onDurationInput(event) {
        this.setData({ formDuration: event.detail.value });
    },

    onBurnedInput(event) {
        this.setData({ formBurned: event.detail.value });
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
        const name = fmt.safeString(this.data.formName).trim();
        const duration = Number(this.data.formDuration);
        const burned = Number(this.data.formBurned);
        if (name === '') {
            wx.showToast({ title: '先写上做了什么运动吧 🌿', icon: 'none' });
            return;
        }
        if (isNaN(duration) || duration < 1 || duration > 1440) {
            wx.showToast({ title: '时长填个 1~1440 的分钟数就好', icon: 'none' });
            return;
        }
        if (isNaN(burned) || burned < 0 || burned > 5000) {
            wx.showToast({ title: '消耗填个 0~5000 的数就好', icon: 'none' });
            return;
        }
        this.setData({ submitting: true, submitText: '正在记…' });
        api.createExerciseRecord({
            exercise_name: name,
            duration_min: duration,
            calories_burned: burned,
            recorded_date: this.data.date,
            note: fmt.safeString(this.data.formNote).trim(),
        }).then(function () {
            that.setData({
                submitting: false,
                submitText: '记一次运动 💪',
                formName: '',
                formDuration: '',
                formBurned: '',
                formNote: '',
            });
            wx.showToast({ title: '记好啦 ✨', icon: 'none' });
            that.loadData();
        }).catch(function () {
            that.setData({ submitting: false, submitText: '记一次运动 💪' });
        });
    },

    deleteRecord(event) {
        const that = this;
        const id = event.currentTarget.dataset.id;
        wx.showModal({
            title: '删掉这次运动？',
            content: '删掉后这一次就不算啦，确定吗？',
            confirmText: '删掉',
            confirmColor: '#EF6461',
            success: function (res) {
                if (!res.confirm) {
                    return;
                }
                api.deleteExerciseRecord(id).then(function () {
                    wx.showToast({ title: '已经删掉啦', icon: 'none' });
                    that.loadData();
                }).catch(function () {
                    // 错误 toast 由 utils/request.js 统一处理
                });
            },
        });
    },
});
