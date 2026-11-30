const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

const WEEK_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const BAR_MAX_RPX = 180;

function pad2(n) {
    return n < 10 ? '0' + n : String(n);
}

function isoDate(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function parseISO(iso) {
    const parts = fmt.safeString(iso).slice(0, 10).split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

function addDays(iso, delta) {
    const d = parseISO(iso);
    d.setDate(d.getDate() + delta);
    return isoDate(d);
}

// 'YYYY-MM-DD' 字典序即时间序
function isAfter(a, b) {
    return a > b;
}

function monthDayText(iso) {
    const parts = fmt.safeString(iso).slice(0, 10).split('-');
    if (parts.length !== 3) {
        return '';
    }
    return Number(parts[1]) + '月' + Number(parts[2]) + '日';
}

function weekName(iso) {
    const d = parseISO(iso);
    return WEEK_NAMES[d.getDay()] || '';
}

function weekRangeText(start, end) {
    return monthDayText(start) + ' - ' + monthDayText(end);
}

// 柱高样式字符串（含渐变），WXML 只做 style 取值
function barStyle(value, peak, from, to) {
    const n = Number(value) || 0;
    const h = n > 0 ? Math.max(12, Math.round((n / peak) * BAR_MAX_RPX)) : 6;
    return 'height: ' + h + 'rpx;background:linear-gradient(180deg,' + from + ',' + to + ');';
}

function summaryFor(days) {
    if (days === 0) {
        return '这一周还没开始记录，下一周一起慢慢来 🌱';
    }
    if (days <= 2) {
        return '已经迈出第一步了，这一周你也很棒 🌿';
    }
    if (days <= 5) {
        return '这一周，你已经很棒了 🌿';
    }
    return '天天都在坚持，真的很了不起 ✨';
}

Page({
    data: {
        isLoading: true,
        isError: false,
        isEmpty: false,
        isReady: false,

        weekEnd: '',
        weekRangeText: '',
        weekHintText: '最近 7 天 · 包含今天',
        nextDisabled: true,
        nextDimCls: 'btn-dim',

        heroValue: '--',
        heroStartText: '周初 -- kg',
        heroEndText: '周末 -- kg',
        heroHeadline: '这一周还没有体重记录，慢慢来 🌱',

        bars: [],
        statCells: [],
        dayList: [],
        summaryText: '这一周，你已经很棒了 🌿',
    },

    onLoad() {
        this.setData({ weekEnd: fmt.todayStr() });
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
        const weekEnd = this.data.weekEnd || fmt.todayStr();
        const today = fmt.todayStr();
        // week_end 最大为今天，且保持完整 7 天窗口
        const nextDisabled = isAfter(addDays(weekEnd, 7), today);
        this.setData({
            isLoading: true,
            isError: false,
            isEmpty: false,
            isReady: false,
            weekRangeText: weekRangeText(addDays(weekEnd, -6), weekEnd),
            weekHintText: weekEnd === today ? '最近 7 天 · 包含今天' : '往期回顾 · 近 7 天',
            nextDisabled: nextDisabled,
            nextDimCls: nextDisabled ? 'btn-dim' : '',
        });
        auth.ensureLogin()
            .then(function () {
                return api.weeklyReport({ week_end: weekEnd });
            })
            .then(function (res) {
                that.applyData(res, weekEnd);
            })
            .catch(function () {
                // 错误 toast 由 utils/request.js 统一处理
                that.setData({ isLoading: false, isError: true, isEmpty: false, isReady: false });
            })
            .then(function () {
                wx.stopPullDownRefresh();
            });
    },

    applyData(res, weekEnd) {
        const data = res || {};
        const daily = data.daily || [];
        const start = fmt.safeString(data.week_start).slice(0, 10) || addDays(weekEnd, -6);
        const end = fmt.safeString(data.week_end).slice(0, 10) || weekEnd;

        const change = data.weight_change_kg;
        const hasWeight = change !== undefined && change !== null;
        const checkinDays = Number(data.checkin_days) || 0;
        const totalIntake = Number(data.total_intake) || 0;
        const totalBurn = Number(data.total_burn) || 0;
        const dietCount = Number(data.diet_record_count) || 0;
        const exerciseCount = Number(data.exercise_record_count) || 0;
        const isEmpty = !hasWeight && checkinDays === 0
            && totalIntake === 0 && totalBurn === 0
            && dietCount === 0 && exerciseCount === 0;

        // Hero：体重变化量用温和表达，无数据给陪伴文案
        let heroValue = '--';
        let heroHeadline = '这一周还没有体重记录，慢慢来 🌱';
        if (hasWeight) {
            const n = Number(change);
            heroValue = (n > 0 ? '+' : '') + n.toFixed(1);
            if (n < -0.05) {
                heroHeadline = '轻了一点，慢慢来就很棒 🌿';
            } else if (n > 0.05) {
                heroHeadline = '有点浮动，别着急，继续就好 ☀️';
            } else {
                heroHeadline = '稳稳的一周，也很棒 ✨';
            }
        }

        // 7 日双柱：峰值统一归一化，高度与渐变都在 JS 里拼好
        let peak = 1;
        daily.forEach(function (d) {
            const i = Number(d.intake) || 0;
            const b = Number(d.burn) || 0;
            if (i > peak) { peak = i; }
            if (b > peak) { peak = b; }
        });

        const bars = daily.map(function (d, index) {
            return {
                id: index,
                weekText: weekName(d.date),
                dateText: fmt.formatDateShort(d.date),
                intakeStyle: barStyle(d.intake, peak, '#FF8A5B', '#F97346'),
                burnStyle: barStyle(d.burn, peak, '#7CC6EE', '#4EA8DE'),
                checked: !!d.checked,
            };
        });

        const statCells = [
            { key: 'checkin', value: checkinDays + ' / 7', label: '打卡天数' },
            { key: 'intake', value: String(totalIntake), label: '总摄入 (千卡)' },
            { key: 'burn', value: String(totalBurn), label: '总消耗 (千卡)' },
            { key: 'records', value: String(dietCount + exerciseCount), label: '饮食 + 运动记录' },
        ];

        const dayList = daily.map(function (d, index) {
            const hasDayWeight = d.weight_kg !== undefined && d.weight_kg !== null;
            const intake = Number(d.intake) || 0;
            const burn = Number(d.burn) || 0;
            return {
                id: index,
                dateText: monthDayText(d.date),
                weekText: weekName(d.date),
                weightText: hasDayWeight ? fmt.kgText(d.weight_kg) + ' kg' : '—',
                weightCls: hasDayWeight ? '' : 'muted',
                checkText: d.checked ? '已打卡' : '还没打卡',
                dotCls: d.checked ? 'rpt-dot-checked' : 'rpt-dot-idle',
                metaText: '摄入 ' + intake + ' · 消耗 ' + burn + ' 千卡',
            };
        });

        this.setData({
            isLoading: false,
            isError: false,
            isReady: true,
            isEmpty: isEmpty,
            weekRangeText: weekRangeText(start, end),
            heroValue: heroValue,
            heroStartText: '周初 ' + fmt.kgText(data.weight_start_kg) + ' kg',
            heroEndText: '周末 ' + fmt.kgText(data.weight_end_kg) + ' kg',
            heroHeadline: heroHeadline,
            bars: bars,
            statCells: statCells,
            dayList: dayList,
            summaryText: summaryFor(checkinDays),
        });
    },

    prevWeek() {
        this.setData({ weekEnd: addDays(this.data.weekEnd, -7) });
        this.loadData();
    },

    nextWeek() {
        if (this.data.nextDisabled) {
            return;
        }
        this.setData({ weekEnd: addDays(this.data.weekEnd, 7) });
        this.loadData();
    },
});
