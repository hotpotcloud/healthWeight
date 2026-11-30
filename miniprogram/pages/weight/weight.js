const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

Page({
    data: {
        viewState: 'loading',
        startText: '--',
        latestText: '--',
        changeText: '暂无变化',
        targetText: '--',
        bars: [],
        hasBars: false,
        list: [],
        total: 0,
        form: {
            weight: '',
            date: '',
            note: '',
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
            return Promise.all([
                api.listWeights({ limit: 100 }),
                api.weightTrend({ days: 30 }),
            ]);
        }).then(function (results) {
            const listRes = results[0] || {};
            const trend = results[1] || {};
            const items = listRes.items || [];
            const trendItems = trend.items || [];
            that.setData({
                viewState: items.length === 0 && trendItems.length === 0 ? 'empty' : 'ready',
                startText: fmt.kgText(trend.start_kg),
                latestText: fmt.kgText(trend.latest_kg),
                changeText: fmt.changeText(trend.change_kg),
                targetText: fmt.kgText(trend.target_kg),
                total: listRes.total || items.length,
                bars: that.buildBars(trendItems),
                hasBars: trendItems.length > 0,
                list: items.map(function (item) {
                    return {
                        id: item.id,
                        dateText: fmt.formatDateCN(item.recorded_date),
                        weightText: fmt.kgText(item.weight_kg),
                        noteText: fmt.safeString(item.note) || '无备注',
                    };
                }),
            });
        }).catch(function () {
            that.setData({ viewState: 'error' });
        }).then(function () {
            wx.stopPullDownRefresh();
        });
    },

    // 把 /weights/trend 的数据换算成可直接用于内联 style 的百分比
    buildBars(items) {
        if (items.length === 0) {
            return [];
        }
        let min = Infinity;
        let max = -Infinity;
        items.forEach(function (item) {
            const v = Number(item.weight_kg);
            if (!isNaN(v)) {
                if (v < min) min = v;
                if (v > max) max = v;
            }
        });
        if (!isFinite(min) || !isFinite(max)) {
            return [];
        }
        const span = max - min;
        const padding = span > 0 ? span * 0.25 : 0.5;
        const low = min - padding;
        const range = max + padding - low || 1;
        const width = Math.min(Math.floor(100 / items.length), 24);
        return items.map(function (item, index) {
            const v = Number(item.weight_kg);
            let percent = isNaN(v) ? 20 : ((v - low) / range) * 78 + 18;
            percent = Math.max(12, Math.min(100, Math.round(percent)));
            return {
                id: index,
                dateLabel: fmt.formatDateShort(item.date),
                valueText: fmt.kgText(item.weight_kg),
                heightPercent: percent,
                barWidth: width,
            };
        });
    },

    onWeightInput(event) {
        this.setData({ 'form.weight': event.detail.value });
    },

    onNoteInput(event) {
        this.setData({ 'form.note': event.detail.value });
    },

    onDateChange(event) {
        this.setData({ 'form.date': event.detail.value });
    },

    submitWeight() {
        const that = this;
        const weight = Number(this.data.form.weight);
        const note = fmt.safeString(this.data.form.note).trim();
        if (!weight || isNaN(weight) || weight < 20 || weight > 400) {
            wx.showToast({ title: '请输入 20-400 之间的体重', icon: 'none' });
            return;
        }
        const payload = {
            weight_kg: weight,
            recorded_date: this.data.form.date || fmt.todayStr(),
        };
        if (note !== '') {
            payload.note = note;
        }
        this.setData({ submitting: true });
        api.createWeight(payload).then(function () {
            wx.showToast({ title: '记录成功', icon: 'success' });
            that.setData({ 'form.weight': '', 'form.note': '' });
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
            title: '删除记录',
            content: '确定删除这条体重记录吗？删除后无法恢复。',
            confirmColor: '#dc2626',
            success: function (res) {
                if (!res.confirm) {
                    return;
                }
                api.deleteWeight(id).then(function () {
                    wx.showToast({ title: '已删除', icon: 'success' });
                    that.loadData();
                }).catch(function () {
                    // 失败提示由 request 统一处理
                });
            },
        });
    },
});
