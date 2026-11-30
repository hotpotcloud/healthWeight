const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

// 营养条完整样式字符串，WXML 只做 style="{{item.barStyle}}" 取值
function barStyle(pct, from, to) {
    const width = Math.max(0, Math.min(100, pct));
    return 'width:' + width + '%;background:linear-gradient(90deg,' + from + ',' + to + ');';
}

Page({
    data: {
        isLoading: true,
        isError: false,
        isEmpty: false,
        isReady: false,

        id: '',
        emoji: '🥗',
        title: '',
        categoryText: '食谱',
        categoryValue: 'breakfast',
        caloriesValue: '--',
        caloriesText: '-- 千卡',
        tags: [],
        nutList: [],
        ingredients: [],
        steps: [],
        noIngredients: true,
        noSteps: true,
        tips: '',
        hasTips: false,

        favoriteIds: [],
        isFavorite: false,
        favBtnCls: 'btn-primary',
        favBtnText: '收藏这道食谱 🤍',
        favBusy: false,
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
        let recipe = null;
        auth.ensureLogin()
            .then(function () {
                return api.getRecipe(that.data.id);
            })
            .then(function (res) {
                recipe = res;
                return api.listFavoriteIds();
            })
            .then(function (res) {
                if (!recipe) {
                    that.setData({ isLoading: false, isError: false, isEmpty: true, isReady: false });
                    return;
                }
                that.applyRecipe(recipe, (res && res.items) || []);
            })
            .catch(function () {
                // 错误 toast 由 utils/request.js 统一处理
                that.setData({ isLoading: false, isError: true, isEmpty: false, isReady: false });
            })
            .then(function () {
                wx.stopPullDownRefresh();
            });
    },

    applyRecipe(recipe, ids) {
        // 多行文本统一在 JS 拆成数组，WXML 只做 wx:for 取值
        const ingredients = fmt.splitLines(recipe.ingredients);
        const steps = fmt.splitLines(recipe.steps).map(function (line, index) {
            return { id: line.id, text: line.text, no: index + 1 };
        });
        const tips = fmt.safeString(recipe.tips).trim();

        const protein = Number(recipe.protein_g) || 0;
        const carbs = Number(recipe.carbs_g) || 0;
        const fat = Number(recipe.fat_g) || 0;
        const sum = protein + carbs + fat;
        const percent = function (value) {
            return sum > 0 ? Math.round((value / sum) * 100) : 0;
        };
        const nutList = [
            {
                key: 'protein',
                label: '蛋白质',
                valueText: fmt.numText(recipe.protein_g, ' g'),
                barStyle: barStyle(percent(protein), '#10B981', '#34D399'),
            },
            {
                key: 'carbs',
                label: '碳水化合物',
                valueText: fmt.numText(recipe.carbs_g, ' g'),
                barStyle: barStyle(percent(carbs), '#FF8A5B', '#F97346'),
            },
            {
                key: 'fat',
                label: '脂肪',
                valueText: fmt.numText(recipe.fat_g, ' g'),
                barStyle: barStyle(percent(fat), '#8B7CF6', '#A78BFA'),
            },
        ];

        const key = String(recipe.id);
        const isFavorite = ids.some(function (id) {
            return String(id) === key;
        });

        this.setData({
            isLoading: false,
            isError: false,
            isEmpty: false,
            isReady: true,
            emoji: recipe.emoji ? recipe.emoji : '🥗',
            title: fmt.safeString(recipe.title),
            categoryText: fmt.RECIPE_CATEGORY_MAP[recipe.category] || '食谱',
            categoryValue: fmt.safeString(recipe.category) || 'breakfast',
            caloriesValue: fmt.numText(recipe.calories, ''),
            caloriesText: fmt.numText(recipe.calories, ' 千卡'),
            tags: fmt.splitTags(recipe.tags),
            nutList: nutList,
            ingredients: ingredients,
            steps: steps,
            noIngredients: ingredients.length === 0,
            noSteps: steps.length === 0,
            tips: tips,
            hasTips: tips !== '',
            favoriteIds: ids.map(String),
            isFavorite: isFavorite,
            favBtnCls: isFavorite ? 'btn-soft' : 'btn-primary',
            favBtnText: isFavorite ? '已收藏 💚' : '收藏这道食谱 🤍',
        });
    },

    toggleFavorite() {
        const that = this;
        if (this.data.favBusy) {
            return;
        }
        const id = this.data.id;
        const key = String(id);
        const ids = this.data.favoriteIds;
        const isFavorite = this.data.isFavorite;
        this.setData({ favBusy: true });
        const task = isFavorite
            ? api.removeFavorite(id)
            : api.addFavorite({ recipe_id: Number(id) });
        task.then(function () {
            const next = isFavorite
                ? ids.filter(function (x) { return x !== key; })
                : ids.concat([key]);
            that.setData({
                favoriteIds: next,
                isFavorite: !isFavorite,
                favBusy: false,
                favBtnCls: isFavorite ? 'btn-primary' : 'btn-soft',
                favBtnText: isFavorite ? '收藏这道食谱 🤍' : '已收藏 💚',
            });
            wx.showToast({ title: isFavorite ? '已取消收藏' : '收好啦 ✨', icon: 'none' });
        }).catch(function () {
            that.setData({ favBusy: false });
        });
    },

    goDiet() {
        // 与 pages/diet 的闭环预填约定：目标页 onShow 读取并清除
        wx.setStorageSync('prefillDiet', {
            food_name: this.data.title,
            calories: Number(this.data.caloriesValue) || 0,
            meal_type: this.data.categoryValue,
        });
        wx.navigateTo({ url: '/pages/diet/diet' });
    },
});
