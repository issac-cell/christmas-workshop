__def('core', function(module, exports, require) {
'use strict';

/* ================================================================
 * 《圣诞礼物工坊》核心逻辑（与渲染无关）
 * 所有数值都在 CONFIG / ITEMS / LIMITED_ITEMS 里，调平衡只改本文件顶部。
 * ================================================================ */

// ---------------- 可调数值 ----------------
var CONFIG = {
  BASE_RATE: 1,                    // 基础产出（礼物/秒）
  BASE_CLICK: 1,                   // 基础点击产出（礼物/次）
  OFFLINE_CAP_SECONDS: 12 * 3600,  // 离线收益上限：12 小时
  HANDS_BASE_COST: 50,             // 「灵巧双手」第 1 级价格
  HANDS_COST_GROWTH: 1.55,         // 「灵巧双手」每升一级的价格倍率
  HANDS_CLICK_PER_LEVEL: 1,        // 「灵巧双手」每级增加的点击产出
  HELPERS_BASE_COST: 100,          // 「小精灵帮手」第 1 级价格
  HELPERS_COST_GROWTH: 1.65,       // 「小精灵帮手」每升一级的价格倍率
  HELPERS_RATE_PER_LEVEL: 1,       // 「小精灵帮手」每级增加的产出（礼物/秒）
  SAVE_KEY: 'christmas_workshop_save_v1', // 存档键名
  SAVE_FLUSH_SECONDS: 2            // 游戏中每隔多久自动落盘一次（秒）
};

// ---------------- 24 件图鉴装饰 ----------------
// x / y 为装饰在圣诞树区域内的相对坐标（0~1，y=0 树顶，y=1 树底）
// type 决定画法：lights 灯串 / bauble 彩球 / candy 拐杖糖 / bell 铃铛 /
// snow 雪花 / bow 蝴蝶结 / sock 圣诞袜 / gift 礼盒 / snowman 雪人 /
// moon 月亮 / star 树顶星
var ITEMS = [
  { id: 'lights1',       name: '暖金灯串',   price: 60,    type: 'lights',  color: '#FFC94D', x: 0.50, y: 0.30 },
  { id: 'bauble_red',    name: '红宝石球',   price: 90,    type: 'bauble',  color: '#E63946', x: 0.38, y: 0.20 },
  { id: 'bauble_blue',   name: '冰蓝彩球',   price: 140,   type: 'bauble',  color: '#4FA3E3', x: 0.63, y: 0.24 },
  { id: 'candy1',        name: '拐杖糖',     price: 210,   type: 'candy',   color: '#E63946', x: 0.30, y: 0.42 },
  { id: 'bell1',         name: '金铃铛',     price: 300,   type: 'bell',    color: '#F2C14E', x: 0.68, y: 0.44 },
  { id: 'lights2',       name: '翡翠灯串',   price: 430,   type: 'lights',  color: '#7BD88F', x: 0.50, y: 0.52 },
  { id: 'snow1',         name: '雪花挂饰',   price: 600,   type: 'snow',    color: '#EAF6FF', x: 0.45, y: 0.12 },
  { id: 'bow1',          name: '红丝绒结',   price: 850,   type: 'bow',     color: '#D7263D', x: 0.56, y: 0.34 },
  { id: 'bauble_gold',   name: '鎏金彩球',   price: 1200,  type: 'bauble',  color: '#FFD166', x: 0.24, y: 0.60 },
  { id: 'sock1',         name: '圣诞袜',     price: 1650,  type: 'sock',    color: '#C0392B', x: 0.73, y: 0.62 },
  { id: 'lights3',       name: '冰晶灯串',   price: 2300,  type: 'lights',  color: '#9AD1FF', x: 0.50, y: 0.74 },
  { id: 'candy2',        name: '薄荷拐杖糖', price: 3100,  type: 'candy',   color: '#3FA46A', x: 0.61, y: 0.70 },
  { id: 'bauble_purple', name: '紫晶彩球',   price: 4200,  type: 'bauble',  color: '#9B5DE5', x: 0.34, y: 0.80 },
  { id: 'bell2',         name: '银铃铛',     price: 5600,  type: 'bell',    color: '#DDE3EA', x: 0.50, y: 0.62 },
  { id: 'snow2',         name: '大雪花',     price: 7400,  type: 'snow',    color: '#FFFFFF', x: 0.67, y: 0.14 },
  { id: 'bow2',          name: '金边蝴蝶结', price: 9500,  type: 'bow',     color: '#F4A259', x: 0.27, y: 0.30 },
  { id: 'gift1',         name: '树下礼盒',   price: 12000, type: 'gift',    color: '#E63946', x: 0.30, y: 1.00 },
  { id: 'bauble_pink',   name: '粉钻彩球',   price: 15000, type: 'bauble',  color: '#FF8FAB', x: 0.56, y: 0.88 },
  { id: 'lights4',       name: '极光灯串',   price: 19000, type: 'lights',  color: '#B388FF', x: 0.50, y: 0.90, multi: true },
  { id: 'snowman',       name: '小雪人',     price: 24000, type: 'snowman', color: '#FFFFFF', x: 0.74, y: 1.00 },
  { id: 'sock2',         name: '金边圣诞袜', price: 30000, type: 'sock',    color: '#7FB069', x: 0.21, y: 0.74 },
  { id: 'bell3',         name: '水晶铃铛',   price: 37000, type: 'bell',    color: '#A8E6FF', x: 0.43, y: 0.48 },
  { id: 'moon1',         name: '月亮挂饰',   price: 45000, type: 'moon',    color: '#FFE9A8', x: 0.79, y: 0.12 },
  { id: 'star_top',      name: '伯利恒之星', price: 50000, type: 'star',    color: '#FFF3B0', x: 0.50, y: 0.02 }
];

// ---------------- 2 件限定装饰（仅 12 月 24–25 日可买，不计入 24 件图鉴） ----------------
var LIMITED_ITEMS = [
  { id: 'halo',    name: '平安夜光环', price: 8888,  type: 'halo',    color: '#FFE9A8' },
  { id: 'bigbell', name: '圣诞大钟',   price: 18888, type: 'bigbell', color: '#F2C14E' }
];

// ---------------- 工具 ----------------
function num(v) { return (typeof v === 'number' && isFinite(v)) ? v : 0; }

function findItem(id) {
  for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].id === id) return ITEMS[i];
  return null;
}
function findLimited(id) {
  for (var i = 0; i < LIMITED_ITEMS.length; i++) if (LIMITED_ITEMS[i].id === id) return LIMITED_ITEMS[i];
  return null;
}

// 数字格式化：12345 -> 1.2万
function formatNum(n) {
  n = Math.floor(num(n));
  if (n < 10000) return '' + n;
  if (n < 100000000) return trimZero(n / 10000) + '万';
  return trimZero(n / 100000000) + '亿';
}
function trimZero(v) {
  var s = v.toFixed(1);
  return s.replace(/\.0$/, '');
}

// 距离 12 月 25 日还有几天（本地日期）；圣诞节当天返回 0
function countdownDays() {
  var now = new Date();
  var start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var target = new Date(now.getFullYear(), 11, 25);
  if (start > target) target = new Date(now.getFullYear() + 1, 11, 25);
  return Math.round((target - start) / 86400000);
}

// 限定装饰是否在开放窗口（本地日期 12 月 24 日或 25 日）
function isLimitedOpen() {
  var d = new Date();
  return d.getMonth() === 11 && (d.getDate() === 24 || d.getDate() === 25);
}

// ---------------- 游戏状态机 ----------------
function createGame(adapter) {
  var state = freshState();
  var flushTimer = 0;

  function freshState() {
    return {
      gifts: 0,          // 当前礼物余额（可为小数，显示时取整）
      lifetime: 0,       // 历史累计获得
      owned: {},         // 已购图鉴装饰 {id: true}
      limitedOwned: {},  // 已购限定装饰 {id: true}
      hands: 0,          // 灵巧双手等级
      helpers: 0,        // 小精灵帮手等级
      nickname: '',      // 卡片昵称
      lastSeen: 0        // 上次落盘时间戳（毫秒），用于离线结算
    };
  }

  function rate() {
    return CONFIG.BASE_RATE + state.helpers * CONFIG.HELPERS_RATE_PER_LEVEL;
  }
  function clickPower() {
    return CONFIG.BASE_CLICK + state.hands * CONFIG.HANDS_CLICK_PER_LEVEL;
  }
  function handsCost() {
    return Math.floor(CONFIG.HANDS_BASE_COST * Math.pow(CONFIG.HANDS_COST_GROWTH, state.hands));
  }
  function helpersCost() {
    return Math.floor(CONFIG.HELPERS_BASE_COST * Math.pow(CONFIG.HELPERS_COST_GROWTH, state.helpers));
  }
  function ownedCount() {
    var n = 0;
    for (var i = 0; i < ITEMS.length; i++) if (state.owned[ITEMS[i].id]) n++;
    return n;
  }

  var game = {
    // 待领取的离线收益（load 时算出，claimOffline 领取后清零）
    pendingOffline: 0,

    // 读取存档并结算离线收益，返回离线赚到的礼物数
    load: function () {
      var saved = null;
      try { saved = adapter.storageGet(CONFIG.SAVE_KEY); } catch (e) { saved = null; }
      if (saved && typeof saved === 'object') {
        state.gifts = num(saved.gifts);
        state.lifetime = num(saved.lifetime);
        state.owned = (saved.owned && typeof saved.owned === 'object') ? saved.owned : {};
        state.limitedOwned = (saved.limitedOwned && typeof saved.limitedOwned === 'object') ? saved.limitedOwned : {};
        state.hands = num(saved.hands);
        state.helpers = num(saved.helpers);
        state.nickname = (typeof saved.nickname === 'string') ? saved.nickname : '';
        state.lastSeen = num(saved.lastSeen);
      }
      var earned = 0;
      if (state.lastSeen > 0) {
        var elapsed = Math.floor((Date.now() - state.lastSeen) / 1000);
        if (elapsed > 0) {
          if (elapsed > CONFIG.OFFLINE_CAP_SECONDS) elapsed = CONFIG.OFFLINE_CAP_SECONDS;
          earned = elapsed * rate();
        }
      }
      game.pendingOffline = earned;
      game.save();
      return earned;
    },

    save: function () {
      state.lastSeen = Date.now();
      try {
        adapter.storageSet(CONFIG.SAVE_KEY, {
          gifts: state.gifts,
          lifetime: state.lifetime,
          owned: state.owned,
          limitedOwned: state.limitedOwned,
          hands: state.hands,
          helpers: state.helpers,
          nickname: state.nickname,
          lastSeen: state.lastSeen
        });
      } catch (e) { /* 存档失败不阻断游戏 */ }
    },

    // 主循环推进（dt 秒）：挂机产出 + 周期落盘
    tick: function (dt) {
      var gain = rate() * dt;
      if (gain > 0) {
        state.gifts += gain;
        state.lifetime += gain;
      }
      flushTimer += dt;
      if (flushTimer >= CONFIG.SAVE_FLUSH_SECONDS) {
        flushTimer = 0;
        game.save();
      }
    },

    // 点击礼物机，返回本次获得
    tap: function () {
      var g = clickPower();
      state.gifts += g;
      state.lifetime += g;
      return g;
    },

    // 领取离线收益（mult=2 为看广告翻倍），返回实际到账
    claimOffline: function (mult) {
      if (game.pendingOffline <= 0) return 0;
      var amt = Math.floor(game.pendingOffline * (mult || 1));
      game.pendingOffline = 0;
      state.gifts += amt;
      state.lifetime += amt;
      game.save();
      return amt;
    },

    // 购买图鉴装饰：返回 'ok' | 'owned' | 'poor' | 'notfound'
    buyItem: function (id) {
      var item = findItem(id);
      if (!item) return 'notfound';
      if (state.owned[id]) return 'owned';
      if (state.gifts < item.price) return 'poor';
      state.gifts -= item.price;
      state.owned[id] = true;
      game.save();
      return 'ok';
    },

    // 购买限定装饰：返回 'ok' | 'owned' | 'poor' | 'closed' | 'notfound'
    buyLimited: function (id) {
      var item = findLimited(id);
      if (!item) return 'notfound';
      if (state.limitedOwned[id]) return 'owned';
      if (!isLimitedOpen()) return 'closed';
      if (state.gifts < item.price) return 'poor';
      state.gifts -= item.price;
      state.limitedOwned[id] = true;
      game.save();
      return 'ok';
    },

    // 购买升级：kind = 'hands' | 'helpers'，返回 'ok' | 'poor'
    buyUpgrade: function (kind) {
      if (kind === 'hands') {
        if (state.gifts < handsCost()) return 'poor';
        state.gifts -= handsCost();
        state.hands += 1;
      } else if (kind === 'helpers') {
        if (state.gifts < helpersCost()) return 'poor';
        state.gifts -= helpersCost();
        state.helpers += 1;
      } else {
        return 'poor';
      }
      game.save();
      return 'ok';
    },

    setNickname: function (name) {
      state.nickname = ('' + (name || '')).slice(0, 12);
      game.save();
    },

    // ---- 只读访问 ----
    getGifts: function () { return state.gifts; },
    getLifetime: function () { return state.lifetime; },
    getRate: rate,
    getClickPower: clickPower,
    getHandsLevel: function () { return state.hands; },
    getHelpersLevel: function () { return state.helpers; },
    getHandsCost: handsCost,
    getHelpersCost: helpersCost,
    getNickname: function () { return state.nickname; },
    isOwned: function (id) { return !!state.owned[id]; },
    isLimitedOwned: function (id) { return !!state.limitedOwned[id]; },
    ownedCount: ownedCount,
    completion: function () { return Math.floor(ownedCount() / ITEMS.length * 100); },
    countdownDays: countdownDays,
    isLimitedOpen: isLimitedOpen
  };

  return game;
}

module.exports = {
  CONFIG: CONFIG,
  ITEMS: ITEMS,
  LIMITED_ITEMS: LIMITED_ITEMS,
  formatNum: formatNum,
  countdownDays: countdownDays,
  isLimitedOpen: isLimitedOpen,
  createGame: createGame
};

});
