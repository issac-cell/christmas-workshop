__def('adapter', function(module, exports, require) {
'use strict';

/* ================================================================
 * 平台适配层（网页 / B站 Toy 版）
 * 接口与抖音版 adapter.js 完全一致，core / render 无需改动。
 * 存档走 localStorage；离线双倍为免费领取（无广告 SDK）；
 * 昵称用预设名单轮换，不开放自由文本输入（Toy 内容安全要求）。
 * ================================================================ */

var PLATFORM = 'web';
var memoryStore = {};

var NICKNAMES = ['圣诞小精灵', '礼物收藏家', '雪夜造梦师', '麋鹿饲养员',
  '星星点灯人', '姜饼烘焙师', '驯鹿快递员', '冬日工坊主'];

// ---------------- 存档 ----------------
function storageGet(key) {
  try {
    var v = window.localStorage.getItem(key);
    if (v !== null && v !== undefined) {
      try { return JSON.parse(v); } catch (e) { return v; }
    }
  } catch (e) { /* localStorage 不可用时降级内存 */ }
  return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
}

function storageSet(key, value) {
  memoryStore[key] = value;
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 内存已有 */ }
}

// ---------------- 提示 ----------------
var toastTimer = null;
function showToast(title) {
  var el = document.getElementById('toast');
  if (!el) { if (window.console) console.log('[toast] ' + title); return; }
  el.textContent = '' + title;
  el.style.opacity = '1';
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.style.opacity = '0'; }, 1500);
}

// ---------------- 离线双倍（免费领取，无广告） ----------------
function showRewardedAd(callback) {
  setTimeout(function () { callback(true); }, 300);
}

// ---------------- 分享 ----------------
function share(payload) {
  var text = (payload && payload.title) ? payload.title : '圣诞礼物工坊';
  if (navigator.share) {
    navigator.share({ title: text, text: text }).catch(function () { /* 用户取消 */ });
  } else {
    showToast('点「存图」保存卡片，再发给朋友吧');
  }
}

// ---------------- 保存图片 ----------------
function saveImage(canvas) {
  function done(url) {
    var a = document.createElement('a');
    a.href = url;
    a.download = 'christmas-tree-card.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast('卡片已保存');
  }
  try {
    if (canvas.toBlob) {
      canvas.toBlob(function (blob) {
        if (blob) done(URL.createObjectURL(blob));
        else showToast('生成图片失败');
      }, 'image/png');
    } else {
      done(canvas.toDataURL('image/png'));
    }
  } catch (e) {
    showToast('生成图片失败');
  }
}

// ---------------- 画布与屏幕 ----------------
function createCanvas() {
  return document.getElementById('game');
}

function getWindowSize() {
  return {
    width: window.innerWidth || 375,
    height: window.innerHeight || 667,
    dpr: Math.min(window.devicePixelRatio || 1, 2)
  };
}

// ---------------- 触摸 / 鼠标 ----------------
function bindTouch(canvas, handler) {
  function point(e) {
    var t = null;
    if (e.touches && e.touches.length) t = e.touches[0];
    else if (e.changedTouches && e.changedTouches.length) t = e.changedTouches[0];
    var cx = t ? t.clientX : e.clientX;
    var cy = t ? t.clientY : e.clientY;
    var r = canvas.getBoundingClientRect();
    var sx = r.width ? (window.innerWidth / r.width) : 1;
    var sy = r.height ? (window.innerHeight / r.height) : 1;
    return { x: (cx - r.left) * sx, y: (cy - r.top) * sy };
  }
  canvas.addEventListener('touchstart', function (e) { var p = point(e); handler('start', p.x, p.y); e.preventDefault(); }, { passive: false });
  canvas.addEventListener('touchmove', function (e) { var p = point(e); handler('move', p.x, p.y); e.preventDefault(); }, { passive: false });
  canvas.addEventListener('touchend', function (e) { var p = point(e); handler('end', p.x, p.y); });
  canvas.addEventListener('mousedown', function (e) { var p = point(e); handler('start', p.x, p.y); });
  canvas.addEventListener('mousemove', function (e) { var p = point(e); handler('move', p.x, p.y); });
  canvas.addEventListener('mouseup', function (e) { var p = point(e); handler('end', p.x, p.y); });
}

// ---------------- 生命周期 ----------------
function onHide(cb) {
  document.addEventListener('visibilitychange', function () { if (document.hidden) cb(); });
  window.addEventListener('pagehide', cb);
}
function onShow(cb) {
  document.addEventListener('visibilitychange', function () { if (!document.hidden) cb(); });
}

// ---------------- 昵称（预设轮换，无自由文本） ----------------
function showKeyboard(currentValue, callback) {
  var idx = NICKNAMES.indexOf(currentValue);
  var next = NICKNAMES[(idx + 1) % NICKNAMES.length];
  showToast('昵称换成「' + next + '」啦');
  callback(next);
}

module.exports = {
  PLATFORM: PLATFORM,
  storageGet: storageGet,
  storageSet: storageSet,
  showToast: showToast,
  showRewardedAd: showRewardedAd,
  share: share,
  saveImage: saveImage,
  createCanvas: createCanvas,
  getWindowSize: getWindowSize,
  bindTouch: bindTouch,
  onHide: onHide,
  onShow: onShow,
  showKeyboard: showKeyboard
};
});
