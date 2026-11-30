const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

Page({
    data: {
        viewState: 'loading',
        greeting: '',
        dateText: '',
        nickname: '',
        latestWeightText: '--',
        targetWeightText: '--',
        streak: 0,
        todayChecked: false,
        mealList: [],
        exerciseList: [],
        hasExercises: false,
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
            return api.todayPlan();
        }).then(function (plan) {
            if (!plan) {
                that.setData({ viewState: 'empty' });
                return;
            }
            that.applyPlan(plan);
        }).catch(function () {
            that.setData({ viewState: 'error' });
        }).then(function () {
            wx.stopPullDownRefresh();
        });
    },

    applyPlan(plan) {
        const user = plan.user || {};
        const recipes = plan.recipes || {};

        const mealList = fmt.RECIPE_CATEGORY_LIST.map(function (cat, index) {
            const recipe = recipes[cat.value] || null;
            return {
                id: recipe ? recipe.id : '',
                key: cat.value,
                label: cat.label,
                noMargin: index % 2 === 1,
                has: recipe !== null,
                title: recipe ? fmt.safeString(recipe.title) : '暂无推荐',
                caloriesText: recipe
                    ? fmt.numText(recipe.calories, ' 千卡')
                    : '去分类页看看',
                emojiMain: recipe && recipe.emoji ? recipe.emoji : '🍽️',
            };
        });

        const exercises = plan.exercises || [];
        const exerciseList = exercises.map(function (item) {
            const intensityText = fmt.INTENSITY_MAP[item.intensity] || '常规强度';
            return {
                id: item.id,
                emoji: item.emoji ? item.emoji : '🏃',
                title: fmt.safeString(item.title),
                categoryText: fmt.EXERCISE_CATEGORY_MAP[item.category] || '运动',
                metaText: intensityText
                    + ' · ' + fmt.numText(item.duration_min, ' 分钟')
                    + ' · ' + fmt.numText(item.calories_burned, ' 千卡'),
            };
        });

        this.setData({
            viewState: 'ready',
            greeting: fmt.greeting(),
            dateText: fmt.formatDateCN(plan.date),
            nickname: fmt.safeString(user.nickname) || '朋友',
            latestWeightText: fmt.kgText(plan.latest_weight_kg),
            targetWeightText: fmt.kgText(plan.target_weight_kg),
            streak: plan.streak || 0,
            todayChecked: !!plan.today_checked,
            mealList: mealList,
            exerciseList: exerciseList,
            hasExercises: exerciseList.length > 0,
        });
    },

    goCheckin() {
        wx.switchTab({ url: '/pages/checkin/checkin' });
    },

    goRecipeList() {
        wx.switchTab({ url: '/pages/recipe/recipe' });
    },

    goRecipe(event) {
        const id = event.currentTarget.dataset.id;
        if (id === '' || id === undefined || id === null) {
            wx.switchTab({ url: '/pages/recipe/recipe' });
            return;
        }
        wx.navigateTo({ url: '/pages/recipe-detail/recipe-detail?id=' + id });
    },

    goExercise(event) {
        const id = event.currentTarget.dataset.id;
        if (id === '' || id === undefined || id === null) {
            return;
        }
        wx.navigateTo({ url: '/pages/exercise-detail/exercise-detail?id=' + id });
    },
});
