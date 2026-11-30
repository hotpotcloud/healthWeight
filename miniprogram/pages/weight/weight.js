const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

const RANGES = [7, 30, 90];
const RANGE_LABEL = { 7: '近 7 天', 30: '近 30 天', 90: '近 90 天' };

function rangeOptionsFor(days) {
    return RANGES.map(function (d) {
        return {
            days: d,
            label: RANGE_LABEL[d],
            cls: d === days ? 'active' : '',
        };
    });
}

// '2026-12-20' -> '12月20日'
function monthDayText(iso) {
    const parts = fmt.safeString(iso).slice(0, 10).split('-');
    if (parts.length !== 3) {
        return '';
    }
    return Number(parts[1]) + '月' + Number(parts[2]) + '日';
}

// 这是体重不是股票：减重用品牌绿，上升用暖橙提示，文案保持温和中性
function changePill(value) {
    if (value === undefined || value === null || value === '') {
        return { text: '稳稳的，慢慢来 🌿', cls: 'wgt-pill-neutral' };
    }
    const n = Number(value);
    if (isNaN(n)) {
        return { text: '稳稳的，慢慢来 🌿', cls: 'wgt-pill-neutral' };
    }
    const abs = Math.abs(n).toFixed(1);
    if (n < -0.05) {
        return { text: '↓ 轻了 ' + abs + ' kg 🌿', cls: 'wgt-pill-down' };
    }
    if (n > 0.05) {
        return { text: '↑ 重了 ' + abs + ' kg ☀️', cls: 'wgt-pill-up' };
    }
    return { text: '这阵子很平稳 ✨', cls: 'wgt-pill-neutral' };
}

// 列表按日期倒序，与「更早一条」比较得到趋势箭头
function buildRecords(items) {
    return (items || []).map(function (item, index, rows) {
        const current = Number(item.weight_kg);
        const older = rows[index + 1];
        let arrow = '🌱';
        let arrowCls = 'wgt-arrow-first';
        let diffText = '第一次记录';
        if (older) {
            const diff = current - Number(older.weight_kg);
            if (diff < -0.05) {
                arrow = '↓';
                arrowCls = 'wgt-arrow-down';
                diffText = '轻了 ' + Math.abs(diff).toFixed(1) + ' kg';
            } else if (diff > 0.05) {
                arrow = '↑';
                arrowCls = 'wgt-arrow-up';
                diffText = '重了 ' + diff.toFixed(1) + ' kg';
            } else {
                arrow = '→';
                arrowCls = 'wgt-arrow-flat';
                diffText = '和上次差不多';
            }
        }
        const note = fmt.safeString(item.note).trim();
        return {
            id: item.id,
            dateText: fmt.formatDateCN(item.recorded_date),
            weightText: fmt.kgText(item.weight_kg),
            noteText: note,
            hasNote: note !== '',
            arrow: arrow,
            arrowCls: arrowCls,
            diffText: diffText,
        };
    });
}

// GoalOut.progress（首页聚合里叫 goal_progress），两种都兼容
function buildGoal(goal) {
    const g = goal || {};
    const progress = g.progress || g.goal_progress || {};
    const pct = Math.max(0, Math.min(100, Math.round(Number(progress.percent) || 0)));
    const lost = progress.lost_kg;
    const remaining = progress.remaining_kg;
    const daysLeft = progress.days_left;
    const estimated = progress.estimated_date;
    const hasGoal = g.target_weight_kg !== undefined && g.target_weight_kg !== null;
    const hasLost = lost !== undefined && lost !== null;
    let daysText = '还没定目标日期';
    if (daysLeft !== undefined && daysLeft !== null) {
        const d = Number(daysLeft);
        daysText = d >= 0 ? '还有 ' + d + ' 天' : '已过目标日 ' + Math.abs(d) + ' 天';
    }
    return {
        goalPercentText: pct + '%',
        goalBarStyle: 'width:' + pct + '%;',
        goalTargetText: hasGoal ? '目标 ' + fmt.kgText(g.target_weight_kg) + ' kg' : '还没设定目标',
        goalLostText: hasLost ? '已减 ' + fmt.kgText(lost) + ' kg' : '已减 -- kg',
        goalRemainingText: (remaining !== undefined && remaining !== null)
            ? '距目标 ' + fmt.kgText(remaining) + ' kg'
            : '距目标 -- kg',
        goalDaysText: daysText,
        goalEstimateText: estimated
            ? '预计 ' + monthDayText(estimated) + ' 达成'
            : '多记几次，就能估算啦',
        goalHint: hasGoal
            ? '每一步都在靠近目标，慢慢来 🌿'
            : '还没设目标也没关系，先把每一次记下来就好 🌱',
    };
}

Page({
    data: {
        isLoading: true,
        isError: false,
        isEmpty: false,
        isReady: false,

        days: 30,
        rangeOptions: rangeOptionsFor(30),
        trendSubText: '近 30 天 · 每一次记录都算数',

        latestText: '--',
        changeText: '稳稳的，慢慢来 🌿',
        changeCls: 'wgt-pill-neutral',
        targetText: '目标 -- kg',
        noTrend: true,
        trendEmptyText: '这段时间还没有体重记录，记一次就能看到曲线啦 🌱',

        goalPercentText: '0%',
        goalBarStyle: 'width:0%;',
        goalTargetText: '还没设定目标',
        goalLostText: '已减 -- kg',
        goalRemainingText: '距目标 -- kg',
        goalDaysText: '还没定目标日期',
        goalEstimateText: '多记几次，就能估算啦',
        goalHint: '还没设目标也没关系，先把每一次记下来就好 🌱',

        records: [],
        recordCount: 0,
        noRecords: true,

        showForm: false,
        formWeight: '',
        formDate: '',
        formDateText: '',
        formNote: '',
        submitting: false,
        submitText: '记下这一次 ✨',
    },

    onLoad() {
        const today = fmt.todayStr();
        this.setData({
            formDate: today,
            formDateText: fmt.formatDateCN(today),
        });
        this._chart = { items: [], targetKg: null };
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
        const days = this.data.days;
        this.setData({ isLoading: true, isError: false, isEmpty: false, isReady: false });
        auth.ensureLogin()
            .then(function () {
                return Promise.all([
                    api.weightTrend({ days: days }),
                    api.listWeights({ limit: 100 }),
                    // 目标未设置或接口异常时，不影响趋势与记录展示
                    api.getGoal().catch(function () { return null; }),
                ]);
            })
            .then(function (results) {
                that.applyData(results[0], results[1], results[2]);
            })
            .catch(function () {
                // 错误 toast 由 utils/request.js 统一处理
                that.setData({ isLoading: false, isError: true, isEmpty: false, isReady: false });
            })
            .then(function () {
                wx.stopPullDownRefresh();
            });
    },

    applyData(trend, listRes, goal) {
        const that = this;
        const list = listRes || {};
        const items = list.items || [];
        const records = buildRecords(items);
        const trendItems = (trend && trend.items) || [];
        const isEmpty = records.length === 0 && trendItems.length === 0;

        const patch = {
            isLoading: false,
            isError: false,
            isReady: true,
            isEmpty: isEmpty,
            records: records,
            recordCount: list.total || records.length,
            noRecords: records.length === 0,
            trendSubText: '近 ' + this.data.days + ' 天 · 每一次记录都算数',
        };
        Object.assign(patch, buildGoal(goal));
        Object.assign(patch, this.trendPatch(trend));
        this._chart = {
            items: trendItems,
            targetKg: trend ? trend.target_kg : null,
        };
        this.setData(patch, function () {
            that.renderChart();
        });
    },

    // 趋势相关的 data 片段，整页加载与切换时间范围共用
    trendPatch(trend) {
        const t = trend || {};
        const items = t.items || [];
        const pill = changePill(t.change_kg);
        const hasTarget = t.target_kg !== undefined && t.target_kg !== null;
        return {
            latestText: fmt.kgText(t.latest_kg),
            changeText: pill.text,
            changeCls: pill.cls,
            targetText: hasTarget ? '目标 ' + fmt.kgText(t.target_kg) + ' kg' : '目标 -- kg',
            noTrend: items.length === 0,
        };
    },

    changeRange(event) {
        const that = this;
        const days = Number(event.currentTarget.dataset.days);
        if (!days || days === this.data.days) {
            return;
        }
        this.setData({
            days: days,
            rangeOptions: rangeOptionsFor(days),
            trendSubText: '近 ' + days + ' 天 · 每一次记录都算数',
        });
        auth.ensureLogin()
            .then(function () {
                return api.weightTrend({ days: days });
            })
            .then(function (res) {
                that._chart = {
                    items: (res && res.items) || [],
                    targetKg: res ? res.target_kg : null,
                };
                const patch = that.trendPatch(res);
                that.setData(patch, function () {
                    that.renderChart();
                });
            })
            .catch(function () {
                // 错误 toast 由 utils/request.js 统一处理
            });
    },

    renderChart() {
        const draw = this.drawChart.bind(this);
        if (typeof wx.nextTick === 'function') {
            wx.nextTick(draw);
        } else {
            draw();
        }
    },

    // canvas 2d 折线图：渐变面积 + 圆滑折线 + 目标虚线 + 端点圆点
    drawChart() {
        const chart = this._chart || { items: [] };
        const items = chart.items || [];
        wx.createSelectorQuery()
            .select('#weightChart')
            .fields({ node: true, size: true })
            .exec(function (res) {
                const info = res && res[0];
                // node 可能为 null（节点未渲染 / 页面不可见），直接放弃绘制
                if (!info || !info.node) {
                    return;
                }
                const canvas = info.node;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    return;
                }
                const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
                const dpr = Number(win.pixelRatio) || 1;
                const windowWidth = Number(win.windowWidth) || 375;
                const w = Number(info.width) || windowWidth;
                const h = Number(info.height) || (360 * windowWidth / 750);
                canvas.width = Math.round(w * dpr);
                canvas.height = Math.round(h * dpr);
                ctx.scale(dpr, dpr);
                ctx.clearRect(0, 0, w, h);

                const valid = items.map(function (it) {
                    return { v: Number(it.weight_kg), date: it.date };
                }).filter(function (p) {
                    return isFinite(p.v);
                });
                if (valid.length === 0) {
                    return;
                }

                // rpx -> px：px = rpx * windowWidth / 750
                const rpx = function (v) { return v * windowWidth / 750; };
                const padL = rpx(28);
                const padR = rpx(28);
                const padT = rpx(54);
                const padB = rpx(42);
                const innerW = w - padL - padR;
                const innerH = h - padT - padB;
                if (innerW <= 0 || innerH <= 0) {
                    return;
                }

                const values = valid.map(function (p) { return p.v; });
                let low = Math.min.apply(null, values);
                let high = Math.max.apply(null, values);
                const target = Number(chart.targetKg);
                const hasTarget = chart.targetKg !== undefined
                    && chart.targetKg !== null
                    && isFinite(target);
                if (hasTarget) {
                    low = Math.min(low, target);
                    high = Math.max(high, target);
                }
                const span = high - low;
                const pad = span > 0 ? span * 0.22 : 0.8;
                low -= pad;
                high += pad;
                const range = high - low || 1;
                const baseY = padT + innerH;

                const points = valid.map(function (p, i) {
                    const x = valid.length === 1
                        ? padL + innerW / 2
                        : padL + (innerW * i) / (valid.length - 1);
                    const y = padT + innerH * (1 - (p.v - low) / range);
                    return { x: x, y: y, v: p.v, date: p.date };
                });

                // 水平参考线
                ctx.lineWidth = 1;
                ctx.strokeStyle = 'rgba(20, 60, 45, 0.07)';
                for (let gi = 0; gi <= 2; gi += 1) {
                    const gy = padT + (innerH * gi) / 2;
                    ctx.beginPath();
                    ctx.moveTo(padL, gy);
                    ctx.lineTo(padL + innerW, gy);
                    ctx.stroke();
                }

                // 目标虚线（暖橙，温和提示）
                if (hasTarget) {
                    const ty = padT + innerH * (1 - (target - low) / range);
                    ctx.save();
                    ctx.setLineDash([rpx(10), rpx(8)]);
                    ctx.lineWidth = rpx(2.5);
                    ctx.strokeStyle = 'rgba(249, 115, 70, 0.62)';
                    ctx.beginPath();
                    ctx.moveTo(padL, ty);
                    ctx.lineTo(padL + innerW, ty);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    ctx.fillStyle = '#F97346';
                    ctx.font = rpx(22) + 'px sans-serif';
                    ctx.textAlign = 'right';
                    ctx.textBaseline = 'bottom';
                    ctx.fillText('目标 ' + fmt.kgText(target) + ' kg', padL + innerW, ty - rpx(6));
                    ctx.restore();
                }

                // 圆滑折线路径（二次贝塞尔，供面积填充与描边复用）
                const curve = function (c) {
                    if (points.length === 1) {
                        return;
                    }
                    for (let i = 1; i < points.length - 1; i += 1) {
                        const mx = (points[i].x + points[i + 1].x) / 2;
                        const my = (points[i].y + points[i + 1].y) / 2;
                        c.quadraticCurveTo(points[i].x, points[i].y, mx, my);
                    }
                    const last = points[points.length - 1];
                    c.quadraticCurveTo(last.x, last.y, last.x, last.y);
                };

                // 渐变填充面积
                const grad = ctx.createLinearGradient(0, padT, 0, baseY);
                grad.addColorStop(0, 'rgba(16, 185, 129, 0.30)');
                grad.addColorStop(1, 'rgba(16, 185, 129, 0.01)');
                ctx.beginPath();
                ctx.moveTo(points[0].x, baseY);
                ctx.lineTo(points[0].x, points[0].y);
                curve(ctx);
                ctx.lineTo(points[points.length - 1].x, baseY);
                ctx.closePath();
                ctx.fillStyle = grad;
                ctx.fill();

                // 折线
                ctx.beginPath();
                ctx.moveTo(points[0].x, points[0].y);
                curve(ctx);
                ctx.strokeStyle = '#0E9F6E';
                ctx.lineWidth = rpx(6);
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.stroke();

                // 数据点 + 端点圆点
                points.forEach(function (p, i) {
                    const isLast = i === points.length - 1;
                    const radius = isLast ? rpx(11) : rpx(6);
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fill();
                    ctx.lineWidth = isLast ? rpx(5) : rpx(3);
                    ctx.strokeStyle = '#0E9F6E';
                    ctx.stroke();
                });

                const last = points[points.length - 1];
                ctx.beginPath();
                ctx.arc(last.x, last.y, rpx(4), 0, Math.PI * 2);
                ctx.fillStyle = '#0E9F6E';
                ctx.fill();

                // 端点数值
                ctx.fillStyle = '#0E9F6E';
                ctx.font = 'bold ' + rpx(24) + 'px sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                const labelX = Math.max(
                    padL + rpx(46),
                    Math.min(w - padR - rpx(46), last.x)
                );
                ctx.fillText(
                    fmt.kgText(last.v) + ' kg',
                    labelX,
                    Math.max(rpx(28), last.y - rpx(20))
                );

                // 首尾日期
                ctx.font = rpx(21) + 'px sans-serif';
                ctx.fillStyle = '#7C8F86';
                ctx.textBaseline = 'bottom';
                ctx.textAlign = 'left';
                ctx.fillText(fmt.formatDateShort(points[0].date), padL, h - rpx(6));
                ctx.textAlign = 'right';
                ctx.fillText(
                    fmt.formatDateShort(last.date),
                    padL + innerW,
                    h - rpx(6)
                );
            });
    },

    goReport() {
        wx.navigateTo({ url: '/pages/report/report' });
    },

    openForm() {
        this.setData({ showForm: true });
    },

    closeForm() {
        this.setData({ showForm: false });
    },

    noop() {},

    onWeightInput(event) {
        this.setData({ formWeight: event.detail.value });
    },

    onNoteInput(event) {
        this.setData({ formNote: event.detail.value });
    },

    onFormDateChange(event) {
        const date = event.detail.value;
        this.setData({
            formDate: date,
            formDateText: fmt.formatDateCN(date),
        });
    },

    submitWeight() {
        const that = this;
        if (this.data.submitting) {
            return;
        }
        const weight = Number(this.data.formWeight);
        if (isNaN(weight) || weight <= 20 || weight >= 400) {
            wx.showToast({ title: '体重填个 20~400 的数就好 🌿', icon: 'none' });
            return;
        }
        const note = fmt.safeString(this.data.formNote).trim();
        this.setData({ submitting: true, submitText: '正在记…' });
        api.createWeight({
            weight_kg: weight,
            recorded_date: this.data.formDate || fmt.todayStr(),
            note: note,
        }).then(function () {
            that.setData({
                submitting: false,
                submitText: '记下这一次 ✨',
                showForm: false,
                formWeight: '',
                formNote: '',
            });
            wx.showToast({ title: '记好啦 ✨', icon: 'none' });
            that.loadData();
        }).catch(function () {
            that.setData({ submitting: false, submitText: '记下这一次 ✨' });
        });
    },

    deleteWeight(event) {
        const that = this;
        const id = event.currentTarget.dataset.id;
        wx.showModal({
            title: '删掉这一条？',
            content: '删掉后这次记录就不算啦，确定吗？',
            confirmText: '删掉',
            confirmColor: '#EF6461',
            success: function (res) {
                if (!res.confirm) {
                    return;
                }
                api.deleteWeight(id).then(function () {
                    wx.showToast({ title: '已经删掉啦', icon: 'none' });
                    that.loadData();
                }).catch(function () {
                    // 错误 toast 由 utils/request.js 统一处理
                });
            },
        });
    },
});
