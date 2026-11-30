const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

function padDate(d) {
    return d.getFullYear() + '-' + fmt.pad2(d.getMonth() + 1) + '-' + fmt.pad2(d.getDate());
}

function parseDate(iso) {
    const parts = fmt.safeString(iso).slice(0, 10).split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

function shiftDays(iso, days) {
    const d = parseDate(iso);
    d.setDate(d.getDate() + days);
    return padDate(d);
}

function shiftYears(iso, years) {
    const d = parseDate(iso);
    d.setFullYear(d.getFullYear() + years);
    return padDate(d);
}

// picker 只能选明天 ~ 三年后；后端要求 target_date 严格晚于今天
function dateBounds() {
    const today = fmt.todayStr();
    return { today: today, start: shiftDays(today, 1), end: shiftYears(today, 3) };
}

function toNumberOrNull(value) {
    if (value === undefined || value === null || value === '') {
        return null;
    }
    const n = Number(value);
    return isNaN(n) ? null : n;
}

// 环形进度：完整 style 字符串在 JS 拼好，WXML 只写 style="{{ringStyle}}"
function ringStyleFor(pct) {
    return 'background: conic-gradient(#FFFFFF 0%, #D9FBE9 '
        + pct + '%, rgba(255,255,255,0.22) ' + pct + '% 100%);';
}

Page({
    data: {
        isLoading: true,
        isError: false,
        isEmpty: false,
        isReady: false,

        // 目标预览卡
        percentText: '0%',
        ringStyle: 'background: conic-gradient(rgba(255,255,255,0.22) 0% 100%);',
        lostText: '',
        remainingText: '',
        latestText: '',
        summaryText: '',
        estimateText: '',
        daysLeftText: '',

        // 表单（值一律用字符串，提交前再转数值 / null）
        formStart: '',
        formTarget: '',
        formCalorie: '',
        formDate: '',
        formDateText: '',
        pickerDate: '',
        dateStart: '',
        dateEnd: '',
        dateHint: '',
        hasDate: false,

        submitting: false,
        submitText: '保存目标 ✨',
    },

    onLoad() {
        const bounds = dateBounds();
        this._original = {
            start_weight_kg: null,
            target_weight_kg: null,
            target_date: '',
            daily_calorie_goal: null,
        };
        this._today = bounds.today;
        this.setData({
            dateStart: bounds.start,
            dateEnd: bounds.end,
            pickerDate: bounds.start,
            dateHint: '选一个未来的日子，不用太赶 🌿',
        });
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
                return api.getGoal();
            })
            .then(function (goal) {
                that.applyGoal(goal);
            })
            .catch(function () {
                // 错误 toast 由 utils/request.js 统一处理
                that.setData({ isLoading: false, isError: true, isReady: false });
            })
            .then(function () {
                wx.stopPullDownRefresh();
            });
    },

    // 统一渲染出口：预览卡文案、环形样式、表单回填、原始值快照都在此算好
    applyGoal(goal) {
        const g = goal || {};
        const p = g.progress || {};
        const bounds = dateBounds();
        const today = bounds.today;
        const pct = Math.max(0, Math.min(100, Math.round(Number(p.percent) || 0)));

        const start = toNumberOrNull(g.start_weight_kg);
        const target = toNumberOrNull(g.target_weight_kg);
        const calorie = toNumberOrNull(g.daily_calorie_goal);
        const rawDate = fmt.safeString(g.target_date).slice(0, 10);
        const hasDate = rawDate !== '';
        const validDate = hasDate && rawDate > today && rawDate <= bounds.end;

        let dateHint = '选一个未来的日子，不用太赶 🌿';
        if (hasDate && rawDate <= today) {
            dateHint = '之前定的日子已经过去啦，换个新的吧 🌿';
        }

        let lostText = '把起始体重记下来，就能看到变化啦';
        if (p.lost_kg !== undefined && p.lost_kg !== null) {
            lostText = '已减 ' + fmt.kgText(p.lost_kg) + ' kg';
        }
        let remainingText = '还差一点点，慢慢来 🌿';
        if (p.remaining_kg !== undefined && p.remaining_kg !== null) {
            remainingText = Number(p.remaining_kg) <= 0
                ? '已经到啦，好棒 ✨'
                : '还剩 ' + fmt.kgText(p.remaining_kg) + ' kg';
        }
        const eta = fmt.safeString(p.estimated_date).slice(0, 10);
        let estimateText = '不赶时间，按自己的节奏就好 🌿';
        if (eta !== '') {
            estimateText = '预计 ' + fmt.formatDateCN(eta) + ' 达成';
        }
        const daysLeftText = (p.days_left !== undefined && p.days_left !== null
            && Number(p.days_left) > 0) ? '还有 ' + p.days_left + ' 天' : '';

        // 保存时只提交与快照不同的字段，避免重复提交历史 target_date 触发后端校验
        this._original = {
            start_weight_kg: start,
            target_weight_kg: target,
            target_date: rawDate,
            daily_calorie_goal: calorie,
        };
        this._today = today;

        this.setData({
            isLoading: false,
            isError: false,
            isEmpty: !(start !== null || target !== null || hasDate),
            isReady: true,
            percentText: pct + '%',
            ringStyle: ringStyleFor(pct),
            lostText: lostText,
            remainingText: remainingText,
            latestText: '当前 ' + fmt.kgText(g.latest_weight_kg) + ' kg',
            summaryText: '起点 ' + fmt.kgText(g.start_weight_kg) + ' kg · 目标 '
                + fmt.kgText(g.target_weight_kg) + ' kg',
            estimateText: estimateText,
            daysLeftText: daysLeftText,
            formStart: start === null ? '' : String(start),
            formTarget: target === null ? '' : String(target),
            formCalorie: calorie === null ? '' : String(calorie),
            formDate: rawDate,
            formDateText: hasDate ? fmt.formatDateCN(rawDate) : '还没定，慢慢来 🌿',
            pickerDate: validDate ? rawDate : bounds.start,
            dateStart: bounds.start,
            dateEnd: bounds.end,
            dateHint: dateHint,
            hasDate: hasDate,
            submitting: false,
            submitText: '保存目标 ✨',
        });
    },

    onStartInput(event) {
        this.setData({ formStart: event.detail.value });
    },

    onTargetInput(event) {
        this.setData({ formTarget: event.detail.value });
    },

    onCalorieInput(event) {
        this.setData({ formCalorie: event.detail.value });
    },

    onDateChange(event) {
        const value = event.detail.value;
        this.setData({
            formDate: value,
            formDateText: fmt.formatDateCN(value),
            pickerDate: value,
            dateHint: '选一个未来的日子，不用太赶 🌿',
            hasDate: true,
        });
    },

    clearDate() {
        const bounds = dateBounds();
        this.setData({
            formDate: '',
            formDateText: '还没定，慢慢来 🌿',
            pickerDate: bounds.start,
            dateStart: bounds.start,
            dateEnd: bounds.end,
            dateHint: '选一个未来的日子，不用太赶 🌿',
            hasDate: false,
        });
    },

    submitGoal() {
        const that = this;
        if (this.data.submitting) {
            return;
        }
        const startStr = fmt.safeString(this.data.formStart).trim();
        const targetStr = fmt.safeString(this.data.formTarget).trim();
        const calorieStr = fmt.safeString(this.data.formCalorie).trim();
        const dateStr = this.data.formDate;
        const orig = this._original || {
            start_weight_kg: null,
            target_weight_kg: null,
            target_date: '',
            daily_calorie_goal: null,
        };
        const today = this._today || fmt.todayStr();

        const start = toNumberOrNull(startStr);
        const target = toNumberOrNull(targetStr);
        const calorie = toNumberOrNull(calorieStr);
        const dateChanged = dateStr !== (orig.target_date || '');

        if (startStr !== '' && (start === null || start < 20 || start > 400)) {
            wx.showToast({ title: '体重填个 20~400 的数就好 🌿', icon: 'none' });
            return;
        }
        if (targetStr !== '' && (target === null || target < 20 || target > 400)) {
            wx.showToast({ title: '体重填个 20~400 的数就好 🌿', icon: 'none' });
            return;
        }
        if (calorieStr !== '' && (calorie === null || calorie < 800 || calorie > 5000
            || Math.round(calorie) !== calorie)) {
            wx.showToast({ title: '热量填个 800~5000 的整数就好', icon: 'none' });
            return;
        }
        if (dateChanged && dateStr !== '' && dateStr <= today) {
            wx.showToast({ title: '挑一个今天之后的日子吧 🌿', icon: 'none' });
            return;
        }

        // 空值 -> null（后端 exclude_unset 会清空该字段），未改动的字段一律不提交
        const payload = {};
        if (start !== (orig.start_weight_kg === undefined ? null : orig.start_weight_kg)) {
            payload.start_weight_kg = start;
        }
        if (target !== (orig.target_weight_kg === undefined ? null : orig.target_weight_kg)) {
            payload.target_weight_kg = target;
        }
        if (calorie !== (orig.daily_calorie_goal === undefined ? null : orig.daily_calorie_goal)) {
            payload.daily_calorie_goal = calorie;
        }
        if (dateChanged) {
            payload.target_date = dateStr === '' ? null : dateStr;
        }
        if (Object.keys(payload).length === 0) {
            wx.showToast({ title: '还没改什么呢，慢慢来 🌿', icon: 'none' });
            return;
        }

        this.setData({ submitting: true, submitText: '正在记…' });
        api.updateGoal(payload)
            .then(function (goal) {
                // 用接口返回的最新 GoalOut 刷新数据与本地快照，再返回上一页（我的页 onShow 会重新拉数据）
                that.applyGoal(goal);
                wx.showToast({ title: '记好啦 ✨', icon: 'none' });
                that.goBack();
            })
            .catch(function () {
                // 错误 toast 由 utils/request.js 统一处理
                that.setData({ submitting: false, submitText: '保存目标 ✨' });
            });
    },

    goBack() {
        const pages = getCurrentPages();
        if (pages.length > 1) {
            wx.navigateBack();
        } else {
            wx.switchTab({ url: '/pages/profile/profile' });
        }
    },

    // 编辑个人资料入口：goal.wxml:103 的资料入口卡绑定此方法，跳到「我的」页内联编辑弹层
    goProfile() {
        wx.switchTab({ url: '/pages/profile/profile' });
    },
});
