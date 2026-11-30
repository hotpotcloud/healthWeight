const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

Page({
    data: {
        viewState: 'loading',
        id: '',
        emoji: '🥗',
        title: '',
        categoryText: '',
        caloriesText: '--',
        proteinText: '--',
        carbsText: '--',
        fatText: '--',
        tags: [],
        ingredients: [],
        steps: [],
        tips: '',
        hasTips: false,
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
            return api.getRecipe(that.data.id);
        }).then(function (recipe) {
            if (!recipe) {
                that.setData({ viewState: 'empty' });
                return;
            }
            const tips = fmt.safeString(recipe.tips).trim();
            that.setData({
                viewState: 'ready',
                emoji: recipe.emoji ? recipe.emoji : '🥗',
                title: fmt.safeString(recipe.title),
                categoryText: fmt.RECIPE_CATEGORY_MAP[recipe.category] || '食谱',
                caloriesText: fmt.numText(recipe.calories, ' 千卡'),
                proteinText: fmt.numText(recipe.protein_g, ' g'),
                carbsText: fmt.numText(recipe.carbs_g, ' g'),
                fatText: fmt.numText(recipe.fat_g, ' g'),
                tags: fmt.splitTags(recipe.tags),
                ingredients: fmt.splitLines(recipe.ingredients),
                steps: fmt.splitLines(recipe.steps),
                tips: tips,
                hasTips: tips !== '',
            });
        }).catch(function () {
            that.setData({ viewState: 'error' });
        }).then(function () {
            wx.stopPullDownRefresh();
        });
    },
});
