const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

Page({
    data: {
        viewState: 'loading',
        segment: 'recipe',
        recipeCat: 'breakfast',
        exerciseCat: 'cardio',
        activeCat: 'breakfast',
        catList: fmt.RECIPE_CATEGORY_LIST,
        segmentTitle: '食谱列表',
        list: [],
        total: 0,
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

    switchSegment(event) {
        const segment = event.currentTarget.dataset.segment;
        if (segment === this.data.segment) {
            return;
        }
        const isRecipe = segment === 'recipe';
        this.setData({
            segment: segment,
            segmentTitle: isRecipe ? '食谱列表' : '运动列表',
            catList: isRecipe ? fmt.RECIPE_CATEGORY_LIST : fmt.EXERCISE_CATEGORY_LIST,
            activeCat: isRecipe ? this.data.recipeCat : this.data.exerciseCat,
            list: [],
        });
        this.loadData();
    },

    switchCat(event) {
        const value = event.currentTarget.dataset.value;
        if (value === this.data.activeCat) {
            return;
        }
        if (this.data.segment === 'recipe') {
            this.setData({ recipeCat: value, activeCat: value });
        } else {
            this.setData({ exerciseCat: value, activeCat: value });
        }
        this.loadData();
    },

    loadData() {
        const that = this;
        const isRecipe = this.data.segment === 'recipe';
        const query = { category: this.data.activeCat, limit: 100 };
        this.setData({ viewState: 'loading' });
        auth.ensureLogin().then(function () {
            return isRecipe ? api.listRecipes(query) : api.listExercises(query);
        }).then(function (res) {
            const items = (res && res.items) || [];
            const list = isRecipe
                ? items.map(function (item) { return that.formatRecipe(item); })
                : items.map(function (item) { return that.formatExercise(item); });
            that.setData({
                viewState: items.length === 0 ? 'empty' : 'ready',
                total: (res && res.total) || items.length,
                list: list,
            });
        }).catch(function () {
            that.setData({ viewState: 'error' });
        }).then(function () {
            wx.stopPullDownRefresh();
        });
    },

    formatRecipe(item) {
        return {
            id: item.id,
            type: 'recipe',
            emoji: item.emoji ? item.emoji : '🥗',
            title: fmt.safeString(item.title),
            categoryText: fmt.RECIPE_CATEGORY_MAP[item.category] || '食谱',
            metaText: fmt.numText(item.calories, ' 千卡')
                + ' · 蛋白 ' + fmt.numText(item.protein_g, 'g')
                + ' · 碳水 ' + fmt.numText(item.carbs_g, 'g')
                + ' · 脂肪 ' + fmt.numText(item.fat_g, 'g'),
            hintText: '查看食材与做法 →',
        };
    },

    formatExercise(item) {
        const intensityText = fmt.INTENSITY_MAP[item.intensity] || '常规强度';
        return {
            id: item.id,
            type: 'exercise',
            emoji: item.emoji ? item.emoji : '🏃',
            title: fmt.safeString(item.title),
            categoryText: fmt.EXERCISE_CATEGORY_MAP[item.category] || '运动',
            metaText: intensityText
                + ' · ' + fmt.numText(item.duration_min, ' 分钟')
                + ' · 消耗 ' + fmt.numText(item.calories_burned, ' 千卡'),
            hintText: '查看动作要点 →',
        };
    },

    goDetail(event) {
        const id = event.currentTarget.dataset.id;
        const type = event.currentTarget.dataset.type;
        const url = type === 'recipe'
            ? '/pages/recipe-detail/recipe-detail?id=' + id
            : '/pages/exercise-detail/exercise-detail?id=' + id;
        wx.navigateTo({ url: url });
    },
});
