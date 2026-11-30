// 集中声明 docs/API.md 中的全部接口。路径、参数名与契约严格一致。
// 小程序端实际使用：认证 / 用户 / 体重 / 打卡 / 食谱 / 运动 / 首页聚合；
// 管理端接口一并声明，便于对照契约（小程序端不会调用 admin 接口）。

const request = require('./request.js');

// 1. 系统
function health() {
    return request.get('/health');
}

// 2. 认证
function wxLogin(data) {
    return request.post('/auth/wx-login', data);
}

function adminLogin(data) {
    return request.post('/auth/admin-login', data);
}

function getMe() {
    return request.get('/auth/me');
}

// 3. 用户
function updateMe(data) {
    return request.put('/users/me', data);
}

function listUsers(query) {
    return request.get('/users', query);
}

// 4. 体重记录
function listWeights(query) {
    return request.get('/weights', query);
}

function createWeight(data) {
    return request.post('/weights', data);
}

function deleteWeight(id) {
    return request.del('/weights/' + id);
}

function weightTrend(query) {
    return request.get('/weights/trend', query);
}

// 5. 打卡
function listCheckins(query) {
    return request.get('/checkins', query);
}

function createCheckin(data) {
    return request.post('/checkins', data);
}

function deleteCheckin(id) {
    return request.del('/checkins/' + id);
}

function listAdminCheckins(query) {
    return request.get('/admin/checkins', query);
}

// 6. 食谱
function listRecipes(query) {
    return request.get('/recipes', query);
}

function getRecipe(id) {
    return request.get('/recipes/' + id);
}

function createRecipe(data) {
    return request.post('/recipes', data);
}

function updateRecipe(id, data) {
    return request.put('/recipes/' + id, data);
}

function deleteRecipe(id) {
    return request.del('/recipes/' + id);
}

// 7. 运动建议
function listExercises(query) {
    return request.get('/exercises', query);
}

function getExercise(id) {
    return request.get('/exercises/' + id);
}

function createExercise(data) {
    return request.post('/exercises', data);
}

function updateExercise(id, data) {
    return request.put('/exercises/' + id, data);
}

function deleteExercise(id) {
    return request.del('/exercises/' + id);
}

// 8. 首页聚合
function todayPlan() {
    return request.get('/plans/today');
}

// 9. 统计
function statsOverview() {
    return request.get('/stats/overview');
}

// 10. 目标管理
function getGoal() {
    return request.get('/users/goal');
}

function updateGoal(data) {
    return request.put('/users/goal', data);
}

// 11. 饮食记录
function listDietRecords(query) {
    return request.get('/diet-records', query);
}

function createDietRecord(data) {
    return request.post('/diet-records', data);
}

function deleteDietRecord(id) {
    return request.del('/diet-records/' + id);
}

// 12. 运动记录
function listExerciseRecords(query) {
    return request.get('/exercise-records', query);
}

function createExerciseRecord(data) {
    return request.post('/exercise-records', data);
}

function deleteExerciseRecord(id) {
    return request.del('/exercise-records/' + id);
}

// 13. 成就徽章
function listAchievements() {
    return request.get('/achievements');
}

// 14. 食谱收藏
function listFavorites() {
    return request.get('/favorites');
}

function listFavoriteIds() {
    return request.get('/favorites/ids');
}

function addFavorite(data) {
    return request.post('/favorites', data);
}

function removeFavorite(recipeId) {
    return request.del('/favorites/' + recipeId);
}

// 15. 数据周报
function weeklyReport(query) {
    return request.get('/reports/weekly', query);
}

module.exports = {
    health: health,
    wxLogin: wxLogin,
    adminLogin: adminLogin,
    getMe: getMe,
    updateMe: updateMe,
    listUsers: listUsers,
    listWeights: listWeights,
    createWeight: createWeight,
    deleteWeight: deleteWeight,
    weightTrend: weightTrend,
    listCheckins: listCheckins,
    createCheckin: createCheckin,
    deleteCheckin: deleteCheckin,
    listAdminCheckins: listAdminCheckins,
    listRecipes: listRecipes,
    getRecipe: getRecipe,
    createRecipe: createRecipe,
    updateRecipe: updateRecipe,
    deleteRecipe: deleteRecipe,
    listExercises: listExercises,
    getExercise: getExercise,
    createExercise: createExercise,
    updateExercise: updateExercise,
    deleteExercise: deleteExercise,
    todayPlan: todayPlan,
    statsOverview: statsOverview,
    getGoal: getGoal,
    updateGoal: updateGoal,
    listDietRecords: listDietRecords,
    createDietRecord: createDietRecord,
    deleteDietRecord: deleteDietRecord,
    listExerciseRecords: listExerciseRecords,
    createExerciseRecord: createExerciseRecord,
    deleteExerciseRecord: deleteExerciseRecord,
    listAchievements: listAchievements,
    listFavorites: listFavorites,
    listFavoriteIds: listFavoriteIds,
    addFavorite: addFavorite,
    removeFavorite: removeFavorite,
    weeklyReport: weeklyReport,
};
