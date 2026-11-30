const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

const WEEK_LABELS = ['日', '一', '二', '三', '四', '五', '六'];
const HISTORY_LIMIT = 8;

function moodOptionsFor(value) {
    return fmt.MOOD_LIST.map(function (m) {
        return {
            value: m.value,
            label: m.label,
            emoji: m.emoji,
            cls: m.value === value ? 'chk-mood chk-mood-active' : 'chk-mood',
        };
    });
}

function streakHint(streak) {
    if (streak <= 0) return '从今天开始，一起慢慢走吧 🌱';
    if (streak < 3) return '已经迈出第一步啦，再走一步';
    if (streak < 7) return '已经很棒了，再走一步 ✨';
    return '这份坚持，真的很了不起 ✨';
}

// 月历全部在 JS 里算成一维数组：前补空白格 + 当月每一天，WXML 只做 wx:for 取值。
function buildCalendar(year, month, checkedMap, todayIso) {
    const firstWeekday = new Date(year, month - 1, 1).getDay();
    const daysInMonth = new Date(year, month, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstWeekday; i += 1) {
        cells.push({ key: 'b' + i, day: '', cls: 'chk-cell chk-cell-blank' });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
        const iso = year + '-' + fmt.pad2(month) + '-' + fmt.pad2(d);
        let cls = 'chk-cell';
        if (checkedMap[iso]) {
            cls += ' chk-cell-checked';
        }
        if (iso === todayIso) {
            cls += ' chk-cell-today';
        }
        if (iso > todayIso) {
            cls += ' chk-cell-future';
        }
        cells.push({ key: 'd' + d, day: String(d), cls: cls });
    }
    return cells;
}

function monthOrder(year, month) {
    return year * 12 + month;
}

Page({
    data: {
        isLoading: true,
        isError: false,
        isEmpty: false,
        isReady: false,

        today: '',
        streak: 0,
        streakHintText: '从今天开始，一起慢慢走吧 🌱',
        total: 0,
        todayChecked: false,

        calTitle: '',
        calYear: 0,
        calMonth: 0,
        weekLabels: WEEK_LABELS,
        calCells: [],
        nextBtnCls: 'chk-cal-nav chk-cal-nav-off',

        moodOptions: moodOptionsFor(''),
        formMood: '',
        formWeight: '',
        formDietNote: '',
        formExerciseNote: '',
        formDirty: false,

        submitting: false,
        submitText: '今天打卡 ✓',
        submitCls: 'btn btn-primary btn-block',

        medalText: '一路攒下的小勋章，看看解锁了哪些',
        medalBarStyle: 'width: 0%;',

        history: [],
    },

    onLoad() {
        const now = new Date();
        const today = fmt.todayStr();
        this._checkedMap = {};
        this._thisYear = now.getFullYear();
        this._thisMonth = now.getMonth() + 1;
        this.setData({
            today: today,
            calYear: this._thisYear,
            calMonth: this._thisMonth,
        });
        this.renderCalendar();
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
                return api.listCheckins({ limit: 100 });
            })
            .then(function (res) {
                that.applyData(res || {});
                // 成就入口卡徽章数单独容错，失败不阻塞打卡页
                that.loadMedal();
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
        const today = this.data.today || fmt.todayStr();
        const checkedMap = {};
        items.forEach(function (item) {
            checkedMap[fmt.safeString(item.checkin_date).slice(0, 10)] = true;
        });
        this._checkedMap = checkedMap;

        // 历史列表：日期 / 心情 / 体重 / 备注摘要，所有文案在 JS 算好
        const history = items.slice(0, HISTORY_LIMIT).map(function (item) {
            const dietNote = fmt.safeString(item.diet_note);
            const exerciseNote = fmt.safeString(item.exercise_note);
            const parts = [];
            if (dietNote !== '') parts.push('🍽️ ' + dietNote);
            if (exerciseNote !== '') parts.push('🏃 ' + exerciseNote);
            let noteText = parts.join('  ·  ');
            if (noteText.length > 40) noteText = noteText.slice(0, 40) + '…';
            const hasWeight = item.weight_kg !== null && item.weight_kg !== undefined;
            return {
                id: item.id,
                dateText: fmt.formatDateCN(item.checkin_date),
                moodEmoji: fmt.MOOD_EMOJI[item.mood] || '📝',
                moodText: fmt.MOOD_MAP[item.mood] || '未记录',
                weightText: hasWeight ? fmt.kgText(item.weight_kg) + ' kg' : '没记体重',
                noteText: noteText,
                hasNote: noteText !== '',
            };
        });

        const streak = Number(data.streak) || 0;
        const todayChecked = !!data.today_checked;
        const patch = {
            isLoading: false,
            isError: false,
            isReady: true,
            isEmpty: history.length === 0,
            streak: streak,
            streakHintText: streakHint(streak),
            total: Number(data.total) || items.length,
            todayChecked: todayChecked,
            history: history,
            submitText: todayChecked ? '更新今日记录 ↻' : '今天打卡 ✓',
        };

        // 后端按 (user_id, date) 幂等覆盖：今日已打卡时预填原记录，方便「更新今日记录」。
        // 用户已经动手编辑过表单时就不覆盖，避免下拉刷新冲掉正在输入的内容。
        if (!this.data.formDirty) {
            let todayItem = null;
            for (let i = 0; i < items.length; i += 1) {
                if (fmt.safeString(items[i].checkin_date).slice(0, 10) === today) {
                    todayItem = items[i];
                    break;
                }
            }
            const mood = todayItem && fmt.MOOD_MAP[todayItem.mood] ? todayItem.mood : '';
            const weight = todayItem && todayItem.weight_kg !== null && todayItem.weight_kg !== undefined
                ? fmt.kgText(todayItem.weight_kg) : '';
            patch.formMood = mood;
            patch.moodOptions = moodOptionsFor(mood);
            patch.formWeight = weight;
            patch.formDietNote = todayItem ? fmt.safeString(todayItem.diet_note) : '';
            patch.formExerciseNote = todayItem ? fmt.safeString(todayItem.exercise_note) : '';
        }

        this.setData(patch);
        this.renderCalendar();
    },

    // 成就墙入口卡的解锁数：独立请求、静默失败，成功后更新入口文案与进度条
    loadMedal() {
        const that = this;
        api.listAchievements().then(function (res) {
            const total = Number(res && res.total) || 0;
            const unlocked = Number(res && res.unlocked_count) || 0;
            if (total > 0) {
                const pct = Math.max(0, Math.min(100, Math.round(unlocked / total * 100)));
                that.setData({
                    medalText: '已解锁 ' + unlocked + ' / ' + total + ' 枚小勋章 ✨',
                    medalBarStyle: 'width: ' + pct + '%;',
                });
            }
        }).catch(function () {
            // 静默回退：入口卡保持默认引导文案
        });
    },

    renderCalendar() {
        const year = this.data.calYear;
        const month = this.data.calMonth;
        // 只能翻到本月，不能切到未来月
        const canGoNext = monthOrder(year, month) < monthOrder(this._thisYear, this._thisMonth);
        this.setData({
            calTitle: year + '年' + month + '月',
            calCells: buildCalendar(year, month, this._checkedMap || {}, this.data.today),
            nextBtnCls: canGoNext ? 'chk-cal-nav' : 'chk-cal-nav chk-cal-nav-off',
        });
    },

    prevMonth() {
        let year = this.data.calYear;
        let month = this.data.calMonth - 1;
        if (month < 1) {
            month = 12;
            year -= 1;
        }
        this.setData({ calYear: year, calMonth: month });
        this.renderCalendar();
    },

    nextMonth() {
        if (this.data.nextBtnCls !== 'chk-cal-nav') {
            return;
        }
        let year = this.data.calYear;
        let month = this.data.calMonth + 1;
        if (month > 12) {
            month = 1;
            year += 1;
        }
        this.setData({ calYear: year, calMonth: month });
        this.renderCalendar();
    },

    selectMood(event) {
        const value = event.currentTarget.dataset.value;
        this.setData({
            formMood: value,
            moodOptions: moodOptionsFor(value),
            formDirty: true,
        });
    },

    onWeightInput(event) {
        this.setData({ formWeight: event.detail.value, formDirty: true });
    },

    onDietInput(event) {
        this.setData({ formDietNote: event.detail.value, formDirty: true });
    },

    onExerciseInput(event) {
        this.setData({ formExerciseNote: event.detail.value, formDirty: true });
    },

    submitCheckin() {
        const that = this;
        if (this.data.submitting) {
            return;
        }
        const mood = this.data.formMood;
        const weightStr = fmt.safeString(this.data.formWeight).trim();
        const dietNote = fmt.safeString(this.data.formDietNote).trim();
        const exerciseNote = fmt.safeString(this.data.formExerciseNote).trim();

        if (mood === '') {
            wx.showToast({ title: '先选个今天的心情吧 🌿', icon: 'none' });
            return;
        }
        let weight = null;
        if (weightStr !== '') {
            weight = Number(weightStr);
            if (isNaN(weight) || weight <= 20 || weight >= 400) {
                wx.showToast({ title: '体重填 20~400 之间的数就好', icon: 'none' });
                return;
            }
        }

        const payload = {
            checkin_date: this.data.today || fmt.todayStr(),
            mood: mood,
            diet_note: dietNote,
            exercise_note: exerciseNote,
        };
        if (weight !== null) {
            payload.weight_kg = weight;
        }

        this.setData({
            submitting: true,
            submitCls: 'btn btn-primary btn-block btn-dim',
        });
        api.createCheckin(payload).then(function () {
            wx.showToast({ title: '记好啦 ✨', icon: 'none' });
            that.setData({
                submitting: false,
                formDirty: false,
                submitCls: 'btn btn-primary btn-block',
            });
            that.loadData();
        }).catch(function () {
            // 错误 toast 由 utils/request.js 统一处理
            that.setData({
                submitting: false,
                submitCls: 'btn btn-primary btn-block',
            });
        });
    },

    confirmDelete(event) {
        const that = this;
        const id = event.currentTarget.dataset.id;
        wx.showModal({
            title: '删掉这一天的打卡？',
            content: '删掉后这一天的记录就不算啦，确定吗？',
            confirmText: '删掉',
            confirmColor: '#EF6461',
            success: function (res) {
                if (!res.confirm) {
                    return;
                }
                api.deleteCheckin(id).then(function () {
                    wx.showToast({ title: '已经删掉啦', icon: 'none' });
                    that.setData({ formDirty: false });
                    that.loadData();
                }).catch(function () {
                    // 错误 toast 由 utils/request.js 统一处理
                });
            },
        });
    },

    goAchievements() {
        wx.navigateTo({ url: '/pages/achievements/achievements' });
    },
});
