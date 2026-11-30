// 所有中文枚举映射与格式化都在此完成，WXML 只做简单取值与 wx:if / wx:for。

const MOOD_LIST = [
    { value: 'great', label: '很棒', emoji: '😄' },
    { value: 'good', label: '不错', emoji: '🙂' },
    { value: 'normal', label: '一般', emoji: '😐' },
    { value: 'bad', label: '低落', emoji: '😔' },
];
const MOOD_MAP = { great: '很棒', good: '不错', normal: '一般', bad: '低落' };
const MOOD_EMOJI = { great: '😄', good: '🙂', normal: '😐', bad: '😔' };

const RECIPE_CATEGORY_LIST = [
    { value: 'breakfast', label: '早餐', emoji: '🌅' },
    { value: 'lunch', label: '午餐', emoji: '🍱' },
    { value: 'dinner', label: '晚餐', emoji: '🌙' },
    { value: 'snack', label: '加餐', emoji: '🍎' },
];
const RECIPE_CATEGORY_MAP = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' };

const EXERCISE_CATEGORY_LIST = [
    { value: 'cardio', label: '有氧', emoji: '🏃' },
    { value: 'strength', label: '力量', emoji: '💪' },
    { value: 'stretch', label: '拉伸', emoji: '🧘' },
];
const EXERCISE_CATEGORY_MAP = { cardio: '有氧', strength: '力量', stretch: '拉伸' };

const INTENSITY_MAP = { low: '低强度', medium: '中强度', high: '高强度' };
const GENDER_MAP = { unknown: '保密', male: '男', female: '女' };
const GENDER_LABELS = ['保密', '男', '女'];
const GENDER_VALUES = ['unknown', 'male', 'female'];

function pad2(n) {
    return n < 10 ? '0' + n : String(n);
}

function todayStr() {
    const d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function greeting() {
    const h = new Date().getHours();
    if (h < 6) return '夜深了';
    if (h < 11) return '早上好';
    if (h < 14) return '中午好';
    if (h < 18) return '下午好';
    return '晚上好';
}

function safeString(value) {
    if (value === undefined || value === null) return '';
    return String(value);
}

// '2026-11-30' -> '11月30日 周一'
function formatDateCN(iso) {
    const s = safeString(iso).slice(0, 10);
    const parts = s.split('-');
    if (parts.length !== 3) return s;
    const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    const day = d.getDay();
    const weekText = isNaN(day) ? '' : week[day];
    return Number(parts[1]) + '月' + Number(parts[2]) + '日 ' + weekText;
}

// '2026-11-30' -> '11-30'
function formatDateShort(iso) {
    return safeString(iso).slice(5, 10);
}

// 体重统一保留一位小数；空值显示 '--'
function kgText(value) {
    if (value === undefined || value === null || value === '') return '--';
    const n = Number(value);
    if (isNaN(n)) return '--';
    return n.toFixed(1);
}

function numText(value, suffix) {
    if (value === undefined || value === null || value === '') return '--';
    const n = Number(value);
    if (isNaN(n)) return '--';
    return String(Math.round(n * 10) / 10) + (suffix || '');
}

function changeText(value) {
    if (value === undefined || value === null || value === '') return '暂无变化';
    const n = Number(value);
    if (isNaN(n)) return '暂无变化';
    if (n > 0) return '+' + n.toFixed(1) + ' kg';
    return n.toFixed(1) + ' kg';
}

// 多行文本 -> [{ id, text }]，供 wx:for + wx:key="id" 渲染
function splitLines(text) {
    const result = [];
    const lines = safeString(text).split('\n');
    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i].replace(/\r/g, '').trim();
        if (line !== '') {
            result.push({ id: result.length, text: line });
        }
    }
    return result;
}

// '高蛋白,低脂' -> [{ id, text }]
function splitTags(text) {
    const result = [];
    const parts = safeString(text).split(/[,，]/);
    for (let i = 0; i < parts.length; i += 1) {
        const t = parts[i].trim();
        if (t !== '') {
            result.push({ id: result.length, text: t });
        }
    }
    return result;
}

module.exports = {
    MOOD_LIST: MOOD_LIST,
    MOOD_MAP: MOOD_MAP,
    MOOD_EMOJI: MOOD_EMOJI,
    RECIPE_CATEGORY_LIST: RECIPE_CATEGORY_LIST,
    RECIPE_CATEGORY_MAP: RECIPE_CATEGORY_MAP,
    EXERCISE_CATEGORY_LIST: EXERCISE_CATEGORY_LIST,
    EXERCISE_CATEGORY_MAP: EXERCISE_CATEGORY_MAP,
    INTENSITY_MAP: INTENSITY_MAP,
    GENDER_MAP: GENDER_MAP,
    GENDER_LABELS: GENDER_LABELS,
    GENDER_VALUES: GENDER_VALUES,
    pad2: pad2,
    todayStr: todayStr,
    greeting: greeting,
    safeString: safeString,
    formatDateCN: formatDateCN,
    formatDateShort: formatDateShort,
    kgText: kgText,
    numText: numText,
    changeText: changeText,
    splitLines: splitLines,
    splitTags: splitTags,
};
