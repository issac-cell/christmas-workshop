'use strict';

/* 《圣诞礼物工坊》网页 / Toy 入口：装配 adapter + core + render 并启动。 */

(function () {
  var Adapter = __mods.adapter;
  var Core = __mods.core;
  var Render = __mods.render;

  var canvas = Adapter.createCanvas();
  var game = Core.createGame(Adapter);

  var offlineEarned = game.load();

  var renderer = Render.createRenderer(canvas, game, Adapter);
  function fit() {
    var size = Adapter.getWindowSize();
    renderer.resize(size.width, size.height, size.dpr);
  }
  fit();
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);

  if (offlineEarned > 0) renderer.showOfflinePopup(offlineEarned);

  Adapter.onHide(function () { game.save(); });

  var lastTime = Date.now();
  function loop() {
    var now = Date.now();
    var dt = (now - lastTime) / 1000;
    lastTime = now;
    if (dt > 0.25) dt = 0.25;
    if (dt > 0) game.tick(dt);
    renderer.draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  window.__christmasGame = game; // 调试钩子（冒烟测试用）
})();
