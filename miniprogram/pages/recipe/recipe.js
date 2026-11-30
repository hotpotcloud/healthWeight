const auth = require('../../utils/auth.js');
const api = require('../../utils/api.js');
const fmt = require('../../utils/format.js');

// 分类胶囊：食谱 4 类 / 运动 3 类，中文名按 docs/API.md 末尾映射
const RECIPE_CATS = [
    { value: 'breakfast', label: '早餐', emoji: '🌅' },
    { value: 'lunch', label: '午餐', emoji: '🍱' },
    { value: 'dinner', label: '晚餐', emoji: '🌙' },
    { value: 'snack', label: '加餐', emoji: '🍎' },
];
const EXERCISE_CATS = [
    { value: 'cardio', label: '有氧', emoji: '🏃' },
    { value: 'strength', label: '力量', emoji: '💪' },
    { value: 'stretch', label: '拉伸', emoji: '🧘' },
];

function catListFor(segment, activeCat) {
    const source = segment === 'recipe' ? RECIPE_CATS : EXERCISE_CATS;
    return source.map(function (cat) {
        return {
            value: cat.value,
            label: cat.label,
            emoji: cat.emoji,
            cls: cat.value === activeCat ? 'active' : '',
        };
    });
}

function truncate(text, max) {
    const s = fmt.safeString(text);
    return s.length > max ? s.slice(0, max) + '…' : s;
}

Page({
    data: {
        isLoading: true,
        isError: false,
        isEmpty: false,
        isReady: false,

        segment: 'recipe',
        segmentTitle: '减脂食谱',
        segRecipeCls: 'active',
        segExerciseCls: '',
        catList: catListFor('recipe', 'breakfast'),
        activeCat: 'breakfast',
        recipeCat: 'breakfast',
        exerciseCat: 'cardio',

        keyword: '',
        onlyFavorites: false,
        favChipCls: '',
        favChipText: '🤍 只看收藏',
        favoriteIds: [],
        favBusyId: '',
        showFavFilter: true,

        list: [],
        total: 0,
        emptyEmoji: '🍃',
        emptyTitle: '这个分类暂时没有内容',
        emptyDesc: '换个分类看看，或下拉刷新试试',
    },

    onLoad() {
        // 原始数据放在页面实例上，避免无谓的大对象 setData
        this._recipes = [];
        this._exercises = [];
        this._catTouched = false;
    },

    onShow() {
        // 「我的」页「我的收藏」入口通过 storage 约定传递「只看收藏」标记
        const onlyFav = wx.getStorageSync('recipeOnlyFavorites');
        if (onlyFav) {
            wx.removeStorageSync('recipeOnlyFavorites');
            this.setData({
                segment: 'recipe',
                activeCat: this.data.recipeCat,
                onlyFavorites: true,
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
        let recipes = [];
        let exercises = [];
        this.setData({ isLoading: true, isError: false, isEmpty: false, isReady: false });
        auth.ensureLogin()
            .then(function () {
                return api.listRecipes({ published_only: true, limit: 100 });
            })
            .then(function (res) {
                recipes = (res && res.items) || [];
                return api.listExercises({ published_only: true, limit: 100 });
            })
            .then(function (res) {
                exercises = (res && res.items) || [];
                return api.listFavoriteIds();
            })
            .then(function (res) {
                that._recipes = recipes;
                that._exercises = exercises;
                that.setData({ favoriteIds: (res && res.items) || [] });
                that.pickDefaultCat();
                that.render();
            })
            .catch(function () {
                // 错误 toast 由 utils/request.js 统一处理
                that.setData({ isLoading: false, isError: true, isEmpty: false, isReady: false });
            })
            .then(function () {
                wx.stopPullDownRefresh();
            });
    },

    // 首屏兜底：默认分类暂无内容时，自动落到第一个有内容的分类
    pickDefaultCat() {
        if (this._catTouched || this.data.onlyFavorites) {
            return;
        }
        const isRecipe = this.data.segment === 'recipe';
        const source = isRecipe ? this._recipes : this._exercises;
        const cats = isRecipe ? RECIPE_CATS : EXERCISE_CATS;
        const hasInCat = function (value) {
            return source.some(function (item) {
                return fmt.safeString(item.category) === value;
            });
        };
        if (hasInCat(this.data.activeCat)) {
            return;
        }
        let first = '';
        for (let i = 0; i < cats.length; i += 1) {
            if (hasInCat(cats[i].value)) {
                first = cats[i].value;
                break;
            }
        }
        if (first === '' || first === this.data.activeCat) {
            return;
        }
        const patch = { activeCat: first };
        if (isRecipe) {
            patch.recipeCat = first;
        } else {
            patch.exerciseCat = first;
        }
        this.setData(patch);
    },

    // 统一渲染出口：所有计算（过滤、枚举中文、样式、禁用态、空态文案）都在此完成
    render() {
        const d = this.data;
        const isRecipe = d.segment === 'recipe';
        const source = isRecipe ? this._recipes : this._exercises;
        const kw = fmt.safeString(d.keyword).trim().toLowerCase();
        const favMap = {};
        (d.favoriteIds || []).forEach(function (id) {
            favMap[String(id)] = true;
        });
        const onlyFav = isRecipe && d.onlyFavorites;
        const activeCat = d.activeCat;
        const that = this;

        const filtered = (source || []).filter(function (item) {
            if (kw !== '' && fmt.safeString(item.title).toLowerCase().indexOf(kw) < 0) {
                return false;
            }
            if (onlyFav) {
                return !!favMap[String(item.id)];
            }
            return fmt.safeString(item.category) === activeCat;
        });

        const list = filtered.map(function (item) {
            const row = isRecipe
                ? that.formatRecipe(item, favMap)
                : that.formatExercise(item);
            row.isRecipeRow = isRecipe;
            row.favDisabled = String(d.favBusyId) === String(item.id);
            return row;
        });

        let emptyEmoji = '🍃';
        let emptyTitle = '这个分类暂时没有内容';
        let emptyDesc = '换个分类看看，或下拉刷新试试';
        if (kw !== '') {
            emptyEmoji = '🔍';
            emptyTitle = '没找到相关的内容';
            emptyDesc = '换个关键词试试，或清空搜索看看';
        }
        if (onlyFav) {
            emptyEmoji = '💚';
            emptyTitle = '还没有收藏的食谱';
            emptyDesc = '遇到喜欢的，点一下小爱心就收好啦';
        }

        this.setData({
            isLoading: false,
            isError: false,
            isReady: list.length > 0,
            isEmpty: list.length === 0,
            list: list,
            total: list.length,
            segmentTitle: isRecipe ? '减脂食谱' : '运动建议',
            segRecipeCls: isRecipe ? 'active' : '',
            segExerciseCls: isRecipe ? '' : 'active',
            showFavFilter: isRecipe,
            catList: catListFor(d.segment, d.activeCat),
            favChipCls: d.onlyFavorites ? 'rcp-fav-chip-on' : '',
            favChipText: d.onlyFavorites ? '❤️ 只看收藏' : '🤍 只看收藏',
            emptyEmoji: emptyEmoji,
            emptyTitle: emptyTitle,
            emptyDesc: emptyDesc,
        });
    },

    formatRecipe(item, favMap) {
        const tags = fmt.splitTags(item.tags);
        let desc = tags.map(function (tag) {
            return tag.text;
        }).join(' · ');
        if (desc === '') {
            desc = '清爽的一餐，慢慢享用 🌿';
        }
        const isFav = !!favMap[String(item.id)];
        return {
            id: item.id,
            type: 'recipe',
            emoji: item.emoji ? item.emoji : '🥗',
            title: fmt.safeString(item.title),
            descText: truncate(desc, 26),
            metaText: fmt.numText(item.calories, ' 千卡'),
            categoryText: fmt.RECIPE_CATEGORY_MAP[item.category] || '食谱',
            favEmoji: isFav ? '❤️' : '🤍',
        };
    },

    formatExercise(item) {
        const desc = fmt.safeString(item.description);
        return {
            id: item.id,
            type: 'exercise',
            emoji: item.emoji ? item.emoji : '🏃',
            title: fmt.safeString(item.title),
            descText: desc === '' ? '动一动，身体会谢谢你 💪' : truncate(desc, 26),
            metaText: fmt.numText(item.duration_min, ' 分钟')
                + ' · ' + fmt.numText(item.calories_burned, ' 千卡'),
            categoryText: fmt.INTENSITY_MAP[item.intensity] || '常规强度',
            favEmoji: '',
        };
    },

    onKeywordInput(event) {
        this.setData({ keyword: event.detail.value });
        if (!this.data.isLoading) {
            this.render();
        }
    },

    clearKeyword() {
        this.setData({ keyword: '' });
        if (!this.data.isLoading) {
            this.render();
        }
    },

    switchSegment(event) {
        const segment = event.currentTarget.dataset.segment;
        if (segment === this.data.segment) {
            return;
        }
        const isRecipe = segment === 'recipe';
        this.setData({
            segment: segment,
            activeCat: isRecipe ? this.data.recipeCat : this.data.exerciseCat,
            onlyFavorites: false,
        });
        if (!this.data.isLoading) {
            this.render();
        }
    },

    switchCat(event) {
        const value = event.currentTarget.dataset.value;
        const isRecipe = this.data.segment === 'recipe';
        if (value === this.data.activeCat && !this.data.onlyFavorites) {
            return;
        }
        this._catTouched = true;
        const patch = { activeCat: value, onlyFavorites: false };
        if (isRecipe) {
            patch.recipeCat = value;
        } else {
            patch.exerciseCat = value;
        }
        this.setData(patch);
        if (!this.data.isLoading) {
            this.render();
        }
    },

    toggleFavFilter() {
        this.setData({ onlyFavorites: !this.data.onlyFavorites });
        if (!this.data.isLoading) {
            this.render();
        }
    },

    showAll() {
        this.setData({ onlyFavorites: false, keyword: '' });
        if (!this.data.isLoading) {
            this.render();
        }
    },

    goDetail(event) {
        const id = event.currentTarget.dataset.id;
        const type = event.currentTarget.dataset.type;
        const url = type === 'recipe'
            ? '/pages/recipe-detail/recipe-detail?id=' + id
            : '/pages/exercise-detail/exercise-detail?id=' + id;
        wx.navigateTo({ url: url });
    },

    toggleFavorite(event) {
        const that = this;
        const id = event.currentTarget.dataset.id;
        const key = String(id);
        if (String(this.data.favBusyId) === key) {
            return;
        }
        const ids = (this.data.favoriteIds || []).map(String);
        const isFav = ids.indexOf(key) >= 0;
        this.setData({ favBusyId: id });
        this.render();
        const task = isFav
            ? api.removeFavorite(id)
            : api.addFavorite({ recipe_id: Number(id) });
        task.then(function () {
            const next = isFav
                ? ids.filter(function (x) { return x !== key; })
                : ids.concat([key]);
            that.setData({ favoriteIds: next, favBusyId: '' });
            wx.showToast({ title: isFav ? '已取消收藏' : '收好啦 ✨', icon: 'none' });
            that.render();
        }).catch(function () {
            that.setData({ favBusyId: '' });
        });
    },
});
