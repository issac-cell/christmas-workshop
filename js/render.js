__def('render', function(module, exports, require) {
'use strict';

/* ================================================================
 * 《圣诞礼物工坊》渲染层：Canvas 2D 绘制 + 触摸交互
 * 三个页签：工坊 / 图鉴 / 卡片。所有装饰均为程序绘制，无图片素材。
 * ================================================================ */

var Core = require('./core');
var ITEMS = Core.ITEMS;
var LIMITED_ITEMS = Core.LIMITED_ITEMS;
var formatNum = Core.formatNum;

var MULTI_COLORS = ['#FF8A80', '#FFD180', '#82B1FF', '#A7FFEB', '#EA80FC'];
var SILHOUETTE = '#26314A'; // 未拥有装饰的剪影色

function createRenderer(canvas, game, adapter) {
  var ctx = canvas.getContext('2d');
  var W = 375, H = 667, DPR = 1, S = 1; // S = W / 375，设计缩放系数

  var tab = 'workshop'; // workshop | album | card
  var hitboxes = [];    // 每帧绘制时重建：{x, y, w, h, action, data}
  var floats = [];      // 点击飘字 {x, y, text, born}
  var shopScroll = 0;
  var shopViewport = null; // {x, y, w, h, contentH}
  var touchState = null;   // {sx, sy, ly, moved}
  var offlinePopup = 0;    // >0 时显示离线收益弹窗（值为金额）
  var machinePulse = 0;    // 礼物机最近一次点击时间（做按压动效）
  var lastDrawTime = Date.now();

  // 背景雪点（相对坐标，创建时随机一次）
  var snowDots = [];
  for (var i = 0; i < 46; i++) {
    snowDots.push({ x: Math.random(), y: Math.random(), r: 0.8 + Math.random() * 1.8 });
  }

  // 商店行顺序：限定在前，图鉴装饰在后
  var shopRows = [];
  LIMITED_ITEMS.forEach(function (it) { shopRows.push({ item: it, limited: true }); });
  ITEMS.forEach(function (it) { shopRows.push({ item: it, limited: false }); });

  // ---------------- 基础绘制工具 ----------------
  function rr(x, y, w, h, r) {
    if (r > w / 2) r = w / 2;
    if (r > h / 2) r = h / 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function text(str, x, y, size, color, align, bold) {
    ctx.font = (bold ? 'bold ' : '') + Math.round(size) + 'px sans-serif';
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('' + str, x, y);
  }

  function hit(x, y, w, h, action, data) {
    hitboxes.push({ x: x, y: y, w: w, h: h, action: action, data: data });
  }

  function addFloat(x, y, str) {
    floats.push({ x: x, y: y, text: str, born: Date.now() });
    if (floats.length > 24) floats.shift();
  }

  // ---------------- 装饰画法 ----------------
  // 在 (x, y) 处以 size 为基准尺寸绘制一件装饰；color 可传 SILHOUETTE 画剪影
  function drawDecor(item, x, y, size, colorOverride) {
    var color = colorOverride || item.color;
    var dark = colorOverride === SILHOUETTE;
    ctx.save();
    ctx.translate(x, y);
    switch (item.type) {
      case 'bauble': {
        ctx.fillStyle = '#8A93A6';
        ctx.fillRect(-size * 0.18, -size * 1.25, size * 0.36, size * 0.3);
        ctx.beginPath(); ctx.arc(0, 0, size, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
        if (!dark) {
          ctx.beginPath(); ctx.arc(-size * 0.35, -size * 0.35, size * 0.28, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
        }
        break;
      }
      case 'star': drawStar(0, 0, size * 1.25, color); break;
      case 'candy': {
        ctx.lineCap = 'round';
        ctx.strokeStyle = color; ctx.lineWidth = size * 0.52;
        ctx.beginPath();
        ctx.moveTo(0, size * 1.15);
        ctx.lineTo(0, -size * 0.35);
        ctx.arc(size * 0.42, -size * 0.35, size * 0.42, Math.PI, 0, false);
        ctx.stroke();
        if (!dark) {
          ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = size * 0.16;
          ctx.setLineDash([size * 0.34, size * 0.34]);
          ctx.beginPath();
          ctx.moveTo(0, size * 1.15);
          ctx.lineTo(0, -size * 0.35);
          ctx.arc(size * 0.42, -size * 0.35, size * 0.42, Math.PI, 0, false);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        break;
      }
      case 'bell': drawBell(0, 0, size, color, dark); break;
      case 'bigbell': drawBell(0, 0, size, color, dark); break;
      case 'bow': {
        ctx.fillStyle = color;
        ctx.save(); ctx.rotate(-0.5);
        ctx.beginPath(); ctx.ellipse(-size * 0.62, 0, size * 0.68, size * 0.4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.save(); ctx.rotate(0.5);
        ctx.beginPath(); ctx.ellipse(size * 0.62, 0, size * 0.68, size * 0.4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.beginPath(); ctx.arc(0, 0, size * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = dark ? color : '#B8860B'; ctx.fill();
        break;
      }
      case 'snow': {
        ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.5, size * 0.14); ctx.lineCap = 'round';
        for (var a = 0; a < 6; a++) {
          var ang = a * Math.PI / 3;
          var ex = Math.cos(ang) * size, ey = Math.sin(ang) * size;
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(ex, ey); ctx.stroke();
          var bx = Math.cos(ang) * size * 0.55, by = Math.sin(ang) * size * 0.55;
          for (var sgn = -1; sgn <= 1; sgn += 2) {
            var bang = ang + sgn * 0.7;
            ctx.beginPath(); ctx.moveTo(bx, by);
            ctx.lineTo(bx + Math.cos(bang) * size * 0.34, by + Math.sin(bang) * size * 0.34); ctx.stroke();
          }
        }
        break;
      }
      case 'sock': {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(-size * 0.42, -size * 1.05);
        ctx.lineTo(size * 0.42, -size * 1.05);
        ctx.lineTo(size * 0.42, size * 0.28);
        ctx.quadraticCurveTo(size * 1.05, size * 0.62, size * 0.72, size * 1.05);
        ctx.quadraticCurveTo(size * 0.45, size * 1.32, -size * 0.05, size * 1.12);
        ctx.quadraticCurveTo(-size * 0.45, size * 0.95, -size * 0.42, size * 0.45);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = dark ? color : '#FFFFFF';
        ctx.fillRect(-size * 0.42, -size * 1.05, size * 0.84, size * 0.34);
        break;
      }
      case 'gift': {
        ctx.fillStyle = color;
        ctx.fillRect(-size, -size * 0.25, size * 2, size * 1.25);
        ctx.fillRect(-size * 1.12, -size * 0.62, size * 2.24, size * 0.4);
        if (!dark) {
          ctx.fillStyle = '#FFD166';
          ctx.fillRect(-size * 0.14, -size * 0.62, size * 0.28, size * 1.62);
        }
        break;
      }
      case 'snowman': {
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(0, size * 0.62, size * 0.78, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(0, -size * 0.42, size * 0.52, 0, Math.PI * 2); ctx.fill();
        if (!dark) {
          ctx.fillStyle = '#222';
          ctx.beginPath(); ctx.arc(-size * 0.18, -size * 0.52, size * 0.07, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(size * 0.18, -size * 0.52, size * 0.07, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#FF8C42';
          ctx.beginPath();
          ctx.moveTo(0, -size * 0.4); ctx.lineTo(size * 0.55, -size * 0.28); ctx.lineTo(0, -size * 0.2);
          ctx.closePath(); ctx.fill();
          ctx.strokeStyle = '#D7263D'; ctx.lineWidth = size * 0.16;
          ctx.beginPath(); ctx.moveTo(-size * 0.4, -size * 0.05); ctx.lineTo(size * 0.4, -size * 0.05); ctx.stroke();
        }
        break;
      }
      case 'moon': {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, size, Math.PI * 0.32, Math.PI * 1.68, false);
        ctx.arc(size * 0.48, -size * 0.12, size * 0.82, Math.PI * 1.52, Math.PI * 0.48, true);
        ctx.closePath(); ctx.fill();
        break;
      }
      case 'halo': {
        ctx.strokeStyle = color; ctx.lineWidth = Math.max(2, size * 0.22);
        ctx.shadowColor = color; ctx.shadowBlur = dark ? 0 : 14;
        ctx.beginPath(); ctx.ellipse(0, 0, size * 1.5, size * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.shadowBlur = 0;
        break;
      }
      default: { // lights 等不在此处绘制（灯串在 drawTree 里成串画）
        ctx.beginPath(); ctx.arc(0, 0, size * 0.6, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawStar(cx, cy, r, color) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var rad = (i % 2 === 0) ? r : r * 0.45;
      var ang = -Math.PI / 2 + i * Math.PI / 5;
      var px = cx + Math.cos(ang) * rad, py = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawBell(x, y, size, color, dark) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y - size * 0.15, size * 0.62, Math.PI, 0, false);
    ctx.lineTo(x + size * 0.88, y + size * 0.55);
    ctx.quadraticCurveTo(x, y + size * 0.78, x - size * 0.88, y + size * 0.55);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y + size * 0.82, size * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = dark ? color : '#B8860B'; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - size * 0.85, size * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
  }

  // 灯串：在 y 高度处画一条下垂的弧线，挂一排闪烁小灯
  function drawLightString(cx, y, halfW, baseColor, multi, now) {
    var sag = halfW * 0.16;
    var steps = 9;
    ctx.strokeStyle = 'rgba(20,40,25,0.8)';
    ctx.lineWidth = Math.max(1, S * 1.2);
    ctx.beginPath();
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var px = cx - halfW + t * halfW * 2;
      var py = y + Math.sin(t * Math.PI) * sag;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    for (var j = 0; j <= steps; j++) {
      var tt = j / steps;
      var lx = cx - halfW + tt * halfW * 2;
      var ly = y + Math.sin(tt * Math.PI) * sag + S * 3;
      var c = multi ? MULTI_COLORS[j % MULTI_COLORS.length] : baseColor;
      var tw = 0.65 + 0.35 * Math.sin(now / 280 + j * 1.7);
      ctx.save();
      ctx.globalAlpha = tw;
      ctx.shadowColor = c; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(lx, ly, S * 3.1, 0, Math.PI * 2);
      ctx.fillStyle = c; ctx.fill();
      ctx.restore();
    }
  }

  // ---------------- 圣诞树 ----------------
  // rect = {x, y, w, h}，树占满该区域
  function drawTree(rect) {
    var cx = rect.x + rect.w / 2;
    var top = rect.y;
    var bottom = rect.y + rect.h;
    var fh = rect.h * 0.86; // 树冠高度
    var now = Date.now();

    // 地面雪
    ctx.beginPath();
    ctx.ellipse(cx, bottom - rect.h * 0.015, rect.w * 0.46, rect.h * 0.045, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(234,246,255,0.9)';
    ctx.fill();

    // 树干
    ctx.fillStyle = '#7A4A21';
    var trunkW = rect.w * 0.09;
    ctx.fillRect(cx - trunkW / 2, top + fh, trunkW, rect.h - fh - rect.h * 0.02);

    // 三层树冠（上浅下深）
    var greens = ['#3E9B5F', '#35854F', '#2B7043'];
    for (var i = 0; i < 3; i++) {
      var apexY = top + fh * (i * 0.22);
      var baseY = top + fh * (0.46 + i * 0.27);
      var halfW = rect.w * (0.19 + i * 0.135);
      ctx.beginPath();
      ctx.moveTo(cx, apexY);
      ctx.lineTo(cx + halfW, baseY);
      ctx.lineTo(cx - halfW, baseY);
      ctx.closePath();
      ctx.fillStyle = greens[i];
      ctx.fill();
      // 树冠顶部雪盖
      ctx.beginPath();
      ctx.moveTo(cx, apexY);
      ctx.lineTo(cx + halfW * 0.28, apexY + (baseY - apexY) * 0.28);
      ctx.lineTo(cx - halfW * 0.28, apexY + (baseY - apexY) * 0.28);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fill();
    }

    function halfWidthAt(fracY) { // fracY: 0 树顶 ~ 1 树冠底
      return rect.w * (0.06 + 0.40 * fracY);
    }

    // 已拥有的装饰
    for (var k = 0; k < ITEMS.length; k++) {
      var item = ITEMS[k];
      if (!game.isOwned(item.id)) continue;
      var px = rect.x + item.x * rect.w;
      if (item.type === 'lights') {
        drawLightString(cx, top + item.y * fh, halfWidthAt(item.y) * 0.92, item.color, !!item.multi, now);
      } else if (item.type === 'star') {
        ctx.save();
        ctx.shadowColor = item.color; ctx.shadowBlur = 16;
        drawStar(cx, top + rect.h * 0.035, rect.w * 0.075, item.color);
        ctx.restore();
      } else if (item.type === 'gift' || item.type === 'snowman') {
        drawDecor(item, px, bottom - rect.h * 0.075, rect.w * 0.052, null);
      } else {
        drawDecor(item, px, top + item.y * fh, rect.w * 0.042, null);
      }
    }
    // 未买树顶星时画一颗暗星作目标提示
    if (!game.isOwned('star_top')) {
      drawStar(cx, top + rect.h * 0.035, rect.w * 0.075, 'rgba(255,243,176,0.28)');
    }

    // 限定：圣诞大钟（挂在树身中央偏下）
    if (game.isLimitedOwned('bigbell')) {
      drawDecor({ type: 'bigbell', color: '#F2C14E' }, cx, top + fh * 0.60, rect.w * 0.085, null);
    }
    // 限定：平安夜光环（悬在树顶星上方）
    if (game.isLimitedOwned('halo')) {
      drawDecor({ type: 'halo', color: '#FFE9A8' }, cx, top - rect.h * 0.01, rect.w * 0.075, null);
    }
  }

  // ---------------- 页签：工坊 ----------------
  function drawWorkshop() {
    var pad = 14 * S;

    // 顶部：礼物计数 + 圣诞倒计时
    text('🎁 ' + formatNum(game.getGifts()), pad, 26 * S, 25 * S, '#FFF6E5', 'left', true);
    text('每秒 +' + game.getRate() + ' · 点击 +' + game.getClickPower(), pad, 50 * S, 12 * S, '#A9BBD9', 'left', false);
    var days = game.countdownDays();
    var cdText = days === 0 ? '🎄 圣诞快乐！' : '距圣诞还有 ' + days + ' 天';
    text(cdText, W - pad, 26 * S, 13 * S, '#FFD166', 'right', true);

    // 圣诞树
    var treeRect = { x: W * 0.07, y: 62 * S, w: W * 0.86, h: Math.min(H * 0.40, W * 1.02) };
    drawTree(treeRect);
    hit(treeRect.x, treeRect.y, treeRect.w, treeRect.h, 'tap', null);

    // 礼物机（大按钮）
    var machY = treeRect.y + treeRect.h + 8 * S;
    var machH = 52 * S;
    var machW = W * 0.74;
    var machX = (W - machW) / 2;
    var pulseAge = Date.now() - machinePulse;
    ctx.save();
    if (pulseAge < 160) {
      ctx.shadowColor = '#E63946'; ctx.shadowBlur = 18;
    }
    rr(machX, machY, machW, machH, 14 * S);
    ctx.fillStyle = '#C62828';
    ctx.fill();
    ctx.restore();
    rr(machX, machY, machW, machH * 0.42, 14 * S);
    ctx.fillStyle = '#E53935';
    ctx.fill();
    text('🎁 礼物机 · 点我 +' + game.getClickPower(), W / 2, machY + machH / 2 + 4 * S, 16 * S, '#FFFFFF', 'center', true);
    hit(machX, machY, machW, machH, 'tap', null);

    // 升级两行（左右各一张卡）
    var upY = machY + machH + 8 * S;
    var upH = 56 * S;
    var cardW = (W - pad * 2 - 8 * S) / 2;
    drawUpgradeCard(pad, upY, cardW, upH, '灵巧双手', 'Lv.' + game.getHandsLevel(),
      '点击 +' + (game.getClickPower()), game.getHandsCost(), 'hands');
    drawUpgradeCard(pad + cardW + 8 * S, upY, cardW, upH, '小精灵帮手', 'Lv.' + game.getHelpersLevel(),
      '每秒 +' + game.getRate(), game.getHelpersCost(), 'helpers');

    // 商店
    var shopTitleY = upY + upH + 16 * S;
    text('装饰商店', pad, shopTitleY, 15 * S, '#FFF6E5', 'left', true);
    text('图鉴 ' + game.ownedCount() + '/24', W - pad, shopTitleY, 12 * S, '#A9BBD9', 'right', false);
    var vpY = shopTitleY + 14 * S;
    var vpH = H - 56 * S - vpY - 6 * S;
    var rowH = 50 * S;
    var contentH = shopRows.length * rowH;
    var maxScroll = Math.max(0, contentH - vpH);
    if (shopScroll < 0) shopScroll = 0;
    if (shopScroll > maxScroll) shopScroll = maxScroll;
    shopViewport = { x: 0, y: vpY, w: W, h: vpH, contentH: contentH };

    ctx.save();
    ctx.beginPath(); ctx.rect(0, vpY, W, vpH); ctx.clip();
    for (var i = 0; i < shopRows.length; i++) {
      var row = shopRows[i];
      var ry = vpY + i * rowH - shopScroll;
      if (ry + rowH < vpY || ry > vpY + vpH) continue;
      drawShopRow(row, pad, ry, W - pad * 2, rowH);
    }
    ctx.restore();
    if (maxScroll > 0) {
      text('↑ 上滑看更多装饰', W / 2, vpY + vpH - 8 * S, 10 * S, 'rgba(169,187,217,0.7)', 'center', false);
    }
  }

  function drawUpgradeCard(x, y, w, h, name, lvText, effectText, cost, kind) {
    rr(x, y, w, h, 10 * S);
    ctx.fillStyle = '#22335A';
    ctx.fill();
    var afford = game.getGifts() >= cost;
    text(name, x + 10 * S, y + 15 * S, 13 * S, '#FFF6E5', 'left', true);
    text(lvText, x + w - 10 * S, y + 15 * S, 12 * S, '#FFD166', 'right', true);
    text(effectText, x + 10 * S, y + 36 * S, 11 * S, '#A9BBD9', 'left', false);
    text('🎁 ' + formatNum(cost), x + w - 10 * S, y + 36 * S, 12 * S, afford ? '#7BD88F' : '#E57373', 'right', true);
    hit(x, y, w, h, 'upgrade', kind);
  }

  function drawShopRow(row, x, y, w, h) {
    var item = row.item;
    var owned = row.limited ? game.isLimitedOwned(item.id) : game.isOwned(item.id);
    rr(x, y + 3 * S, w, h - 6 * S, 10 * S);
    ctx.fillStyle = row.limited ? '#3A2E17' : '#1D2C4E';
    ctx.fill();

    // 左侧小图标
    var iconX = x + 24 * S, iconY = y + h / 2;
    if (item.type === 'lights') {
      for (var d = 0; d < 3; d++) {
        ctx.beginPath(); ctx.arc(iconX - 10 * S + d * 10 * S, iconY, 3.4 * S, 0, Math.PI * 2);
        ctx.fillStyle = item.multi ? MULTI_COLORS[d] : item.color; ctx.fill();
      }
    } else {
      drawDecor(item, iconX, iconY, 11 * S, null);
    }

    // 名称与副标题
    var name = item.name + (row.limited ? ' · 限定' : '');
    text(name, x + 46 * S, y + h / 2 - 9 * S, 13 * S, '#FFF6E5', 'left', true);
    var sub = '';
    if (row.limited) {
      sub = game.isLimitedOpen() ? '平安夜限定 · 正在开放购买' : '仅 12 月 24–25 日开放购买';
    } else {
      sub = owned ? '已挂到圣诞树上' : '点亮图鉴 · 挂到树上';
    }
    text(sub, x + 46 * S, y + h / 2 + 10 * S, 10 * S, '#A9BBD9', 'left', false);

    // 右侧价格 / 状态
    if (owned) {
      text('已拥有', x + w - 10 * S, y + h / 2, 12 * S, '#7BD88F', 'right', true);
    } else {
      var afford = game.getGifts() >= item.price;
      text('🎁 ' + formatNum(item.price), x + w - 10 * S, y + h / 2, 13 * S, afford ? '#FFD166' : '#8A93A6', 'right', true);
    }
    hit(x, y, w, h, row.limited ? 'buyLimited' : 'buyItem', item.id);
  }

  // ---------------- 页签：图鉴 ----------------
  function drawAlbum() {
    var pad = 14 * S;
    text('装饰图鉴', pad, 30 * S, 20 * S, '#FFF6E5', 'left', true);
    text(game.ownedCount() + ' / 24 · 完成度 ' + game.completion() + '%', W - pad, 30 * S, 13 * S, '#FFD166', 'right', true);
    text('集齐 24 件装饰，把圣诞树打扮到最华丽', pad, 54 * S, 11 * S, '#A9BBD9', 'left', false);

    var cols = 4, gap = 8 * S;
    var gridTop = 68 * S;
    var availH = H - 56 * S - gridTop - 8 * S;
    var cellW = (W - pad * 2 - gap * (cols - 1)) / cols;
    var cellH = cellW * 1.16;
    if (cellH * 6 + gap * 5 > availH) {
      cellH = (availH - gap * 5) / 6;
      cellW = Math.min(cellW, cellH / 1.16);
    }
    var gridW = cellW * cols + gap * (cols - 1);
    var startX = (W - gridW) / 2;

    for (var i = 0; i < ITEMS.length; i++) {
      var item = ITEMS[i];
      var col = i % cols, rowIdx = Math.floor(i / cols);
      var cx0 = startX + col * (cellW + gap);
      var cy0 = gridTop + rowIdx * (cellH + gap);
      var owned = game.isOwned(item.id);
      rr(cx0, cy0, cellW, cellH, 10 * S);
      ctx.fillStyle = owned ? '#274069' : '#182642';
      ctx.fill();
      var iconY = cy0 + cellH * 0.36;
      if (item.type === 'lights') {
        for (var d = 0; d < 3; d++) {
          ctx.beginPath();
          ctx.arc(cx0 + cellW / 2 - 11 * S + d * 11 * S, iconY, 4 * S, 0, Math.PI * 2);
          ctx.fillStyle = owned ? (item.multi ? MULTI_COLORS[d] : item.color) : SILHOUETTE;
          ctx.fill();
        }
      } else {
        drawDecor(item, cx0 + cellW / 2, iconY, cellW * 0.20, owned ? null : SILHOUETTE);
      }
      text(item.name, cx0 + cellW / 2, cy0 + cellH * 0.72, 10 * S, owned ? '#FFF6E5' : '#7C8DB0', 'center', false);
      text(owned ? '已点亮' : '🎁 ' + formatNum(item.price), cx0 + cellW / 2, cy0 + cellH * 0.88, 10 * S, owned ? '#7BD88F' : '#A9BBD9', 'center', false);
    }
  }

  // ---------------- 页签：卡片 ----------------
  function drawCard() {
    var pad = 16 * S;
    text('我的圣诞树卡片', pad, 28 * S, 18 * S, '#FFF6E5', 'left', true);

    var cardX = pad, cardY = 48 * S;
    var cardW = W - pad * 2;
    var cardH = Math.min(H * 0.60, cardW * 1.28);
    rr(cardX, cardY, cardW, cardH, 16 * S);
    ctx.fillStyle = '#FFF8EC';
    ctx.fill();

    var nickname = game.getNickname() || '我';
    text(nickname + ' 的圣诞树', cardX + cardW / 2, cardY + 30 * S, 19 * S, '#5B3A1E', 'center', true);

    var treeRect = { x: cardX + 18 * S, y: cardY + 52 * S, w: cardW - 36 * S, h: cardH - 118 * S };
    // 卡片内先垫一层夜空色，树更醒目
    rr(treeRect.x - 6 * S, treeRect.y - 4 * S, treeRect.w + 12 * S, treeRect.h + 8 * S, 12 * S);
    ctx.fillStyle = '#20335C';
    ctx.fill();
    drawTree(treeRect);

    text('完成度 ' + game.completion() + '% · 已收集 ' + game.ownedCount() + '/24',
      cardX + cardW / 2, cardY + cardH - 42 * S, 13 * S, '#5B3A1E', 'center', true);
    text('累计获得 🎁 ' + formatNum(game.getLifetime()) + ' · 圣诞礼物工坊',
      cardX + cardW / 2, cardY + cardH - 20 * S, 11 * S, '#9A7B52', 'center', false);

    // 卡片下方三个操作
    var btnY = cardY + cardH + 14 * S;
    var btnH = 44 * S;
    var btnW = (W - pad * 2 - 16 * S) / 3;
    drawCardBtn(pad, btnY, btnW, btnH, '改昵称', '#22335A', 'editName');
    drawCardBtn(pad + btnW + 8 * S, btnY, btnW, btnH, '分享', '#22335A', 'shareCard');
    drawCardBtn(pad + (btnW + 8 * S) * 2, btnY, btnW, btnH, '保存图片', '#C62828', 'saveCard');
    text('小提示：保存的图片就是这张卡片，截图发笔记也很好看',
      W / 2, btnY + btnH + 18 * S, 10 * S, '#A9BBD9', 'center', false);
  }

  function drawCardBtn(x, y, w, h, label, bg, action) {
    rr(x, y, w, h, 10 * S);
    ctx.fillStyle = bg;
    ctx.fill();
    text(label, x + w / 2, y + h / 2, 13 * S, '#FFFFFF', 'center', true);
    hit(x, y, w, h, action, null);
  }

  // ---------------- 底部页签栏 ----------------
  var TABS = [
    { id: 'workshop', label: '🎁 工坊' },
    { id: 'album', label: '📖 图鉴' },
    { id: 'card', label: '🎄 卡片' }
  ];
  function drawTabBar() {
    var barH = 56 * S;
    var y = H - barH;
    ctx.fillStyle = '#131F3A';
    ctx.fillRect(0, y, W, barH);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, y, W, 1);
    var tw = W / TABS.length;
    for (var i = 0; i < TABS.length; i++) {
      var t = TABS[i];
      var active = tab === t.id;
      text(t.label, tw * i + tw / 2, y + barH / 2, 15 * S, active ? '#FFD166' : '#8FA3C4', 'center', active);
      hit(tw * i, y, tw, barH, 'tab', t.id);
    }
  }

  // ---------------- 离线收益弹窗 ----------------
  function drawOfflinePopup() {
    ctx.fillStyle = 'rgba(5,10,24,0.66)';
    ctx.fillRect(0, 0, W, H);
    hitboxes = []; // 弹窗打开时只响应弹窗内控件

    var pw = W * 0.82, ph = 218 * S;
    var px = (W - pw) / 2, py = (H - ph) / 2;
    rr(px, py, pw, ph, 16 * S);
    ctx.fillStyle = '#FFF8EC';
    ctx.fill();
    text('欢迎回来！', px + pw / 2, py + 34 * S, 19 * S, '#5B3A1E', 'center', true);
    text('你不在的时候，小精灵攒了', px + pw / 2, py + 66 * S, 13 * S, '#9A7B52', 'center', false);
    text('🎁 ' + formatNum(offlinePopup), px + pw / 2, py + 96 * S, 26 * S, '#C62828', 'center', true);
    text('（离线收益最多累计 12 小时）', px + pw / 2, py + 124 * S, 11 * S, '#9A7B52', 'center', false);

    var bw = (pw - 36 * S) / 2, bh = 44 * S, by = py + ph - bh - 16 * S;
    rr(px + 12 * S, by, bw, bh, 10 * S);
    ctx.fillStyle = '#22335A'; ctx.fill();
    text('收下', px + 12 * S + bw / 2, by + bh / 2, 14 * S, '#FFFFFF', 'center', true);
    hit(px + 12 * S, by, bw, bh, 'offlineClaim', null);

    rr(px + 24 * S + bw, by, bw, bh, 10 * S);
    ctx.fillStyle = '#C62828'; ctx.fill();
    text('双倍领取', px + 24 * S + bw + bw / 2, by + bh / 2, 14 * S, '#FFFFFF', 'center', true);
    hit(px + 24 * S + bw, by, bw, bh, 'offlineDouble', null);
  }

  // ---------------- 飘字 ----------------
  function drawFloats(now) {
    var keep = [];
    for (var i = 0; i < floats.length; i++) {
      var f = floats[i];
      var age = (now - f.born) / 1000;
      if (age > 1.2) continue;
      keep.push(f);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - age / 1.2);
      text(f.text, f.x, f.y - age * 44 * S, 17 * S, '#FFD166', 'center', true);
      ctx.restore();
    }
    floats = keep;
  }

  // ---------------- 主绘制 ----------------
  function draw() {
    var now = Date.now();
    lastDrawTime = now;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    hitboxes = [];

    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#1B2A4A');
    grad.addColorStop(1, '#0E1930');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (var i = 0; i < snowDots.length; i++) {
      var d = snowDots[i];
      ctx.beginPath();
      ctx.arc(d.x * W, (d.y + (now / 26000) * (0.3 + d.r * 0.2)) % 1 * H, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (tab === 'workshop') drawWorkshop();
    else if (tab === 'album') drawAlbum();
    else drawCard();

    drawTabBar();
    if (offlinePopup > 0) drawOfflinePopup();
    drawFloats(now);
  }

  // ---------------- 触摸 ----------------
  function handleTap(x, y) {
    for (var i = hitboxes.length - 1; i >= 0; i--) {
      var hb = hitboxes[i];
      if (x >= hb.x && x <= hb.x + hb.w && y >= hb.y && y <= hb.y + hb.h) {
        dispatch(hb, x, y);
        return;
      }
    }
  }

  function dispatch(hb, x, y) {
    switch (hb.action) {
      case 'tab': tab = hb.data; break;
      case 'tap': {
        var g = game.tap();
        machinePulse = Date.now();
        addFloat(x, y - 10 * S, '+' + g);
        break;
      }
      case 'upgrade': {
        var r1 = game.buyUpgrade(hb.data);
        if (r1 === 'ok') adapter.showToast('升级成功！');
        else adapter.showToast('礼物不够，继续攒攒吧');
        break;
      }
      case 'buyItem': {
        var r2 = game.buyItem(hb.data);
        if (r2 === 'ok') adapter.showToast('装饰上树啦！');
        else if (r2 === 'owned') adapter.showToast('已经拥有啦');
        else adapter.showToast('礼物不够，继续攒攒吧');
        break;
      }
      case 'buyLimited': {
        var r3 = game.buyLimited(hb.data);
        if (r3 === 'ok') adapter.showToast('限定装饰到手！');
        else if (r3 === 'owned') adapter.showToast('已经拥有啦');
        else if (r3 === 'closed') adapter.showToast('限定装饰只在 12 月 24–25 日开放购买');
        else adapter.showToast('礼物不够，继续攒攒吧');
        break;
      }
      case 'offlineClaim':
        game.claimOffline(1);
        offlinePopup = 0;
        break;
      case 'offlineDouble':
        adapter.showRewardedAd(function (ok) {
          game.claimOffline(ok ? 2 : 1);
          offlinePopup = 0;
          if (ok) adapter.showToast('离线收益翻倍！');
        });
        break;
      case 'editName':
        adapter.showKeyboard(game.getNickname(), function (v) {
          if (v !== null && v !== undefined) game.setNickname(v);
        });
        break;
      case 'shareCard':
        adapter.share({
          title: (game.getNickname() || '我') + ' 的圣诞树 · 完成度 ' + game.completion() + '%',
          desc: '圣诞礼物工坊：挂机攒礼物，把圣诞树打扮起来'
        });
        break;
      case 'saveCard':
        adapter.saveImage(canvas);
        break;
    }
  }

  function onTouch(type, x, y) {
    if (type === 'start') {
      touchState = { sx: x, sy: y, ly: y, moved: false };
    } else if (type === 'move' && touchState) {
      var dy = y - touchState.ly;
      touchState.ly = y;
      if (Math.abs(y - touchState.sy) > 8) touchState.moved = true;
      if (touchState.moved && tab === 'workshop' && offlinePopup <= 0 && shopViewport &&
          y >= shopViewport.y && y <= shopViewport.y + shopViewport.h) {
        shopScroll -= dy;
      }
    } else if (type === 'end') {
      if (touchState && !touchState.moved) handleTap(x, y);
      touchState = null;
    }
  }

  adapter.bindTouch(canvas, onTouch);

  return {
    draw: draw,
    resize: function (w, h, dpr) {
      W = w; H = h; DPR = dpr || 1; S = w / 375;
      canvas.width = Math.round(w * DPR);
      canvas.height = Math.round(h * DPR);
    },
    showOfflinePopup: function (amount) { offlinePopup = amount; }
  };
}

module.exports = { createRenderer: createRenderer };

});
