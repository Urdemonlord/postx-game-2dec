// STACK! — a tiny tower-stacking game, written for the make.fun video-on-X bounty.
// One prompt: "make me a tiny game: stack the tower, drop the blocks".
// A block slides above the tower. Drop it: the overhang is cut off and tumbles away.
// A near-perfect drop snaps into place, grows the combo, and flashes PERFECT!
// Miss the tower entirely and the run ends. Standard library-free, no network,
// plain canvas 2D. Human play: click / tap / Space / ArrowDown drops the block.
// Demo mode runs an autoplay bot (seeded, so the recorded video is reproducible).
(function () {
  'use strict';

  var W = 1080, H = 1920;
  var GROUND_Y = 1780;
  var BLOCK_H = 84;
  var BASE_W = 360;
  var PERFECT_TOL = 12;
  var GRAVITY = 5200; // px/s^2 for a falling block

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function createGame(canvas, opts) {
    opts = opts || {};
    var ctx = canvas.getContext('2d');
    var demo = !!opts.demo;
    var timeScale = opts.timeScale || 1;
    var rng = mulberry32(demo ? 20261202 : ((Math.random() * 1e9) | 0));
    var best = 0;

    var state = null;
    var camY = 0;       // world offset: screen y = world y - camY
    var camTarget = 0;
    var particles = [];
    var debris = [];
    var banners = [];
    var shake = 0;
    var overTimer = 0;
    var overCount = 0;
    var flash = 0;      // perfect flash 0..1
    var elapsed = 0;
    var running = true;

    // Pre-render the sky once: a full-screen gradient + starfield every frame
    // costs enough at 1080x1920 to drag rAF below 30 fps while recording.
    var bgCanvas = document.createElement('canvas');
    bgCanvas.width = W; bgCanvas.height = H;
    (function paintBg() {
      var b = bgCanvas.getContext('2d');
      var g = b.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0b1026');
      g.addColorStop(0.6, '#131a3a');
      g.addColorStop(1, '#1c1440');
      b.fillStyle = g;
      b.fillRect(0, 0, W, H);
      b.fillStyle = 'rgba(255,255,255,0.5)';
      for (var s = 0; s < 40; s++) {
        var sx = (s * 173) % W, sy = (s * 311) % 900;
        b.globalAlpha = 0.15 + ((s * 7) % 10) / 40;
        b.fillRect(sx, sy, 3, 3);
      }
      b.globalAlpha = 1;
    })();

    function blockColor(i) {
      var hue = (265 + i * 47) % 360;
      return 'hsl(' + hue + ', 72%, 58%)';
    }
    function blockEdge(i) {
      var hue = (265 + i * 47) % 360;
      return 'hsl(' + hue + ', 75%, 42%)';
    }

    function reset() {
      state = {
        blocks: [{ x: W / 2 - BASE_W / 2, y: GROUND_Y - BLOCK_H, w: BASE_W, i: 0 }],
        moving: null,
        falling: null,
        score: 0,
        placed: 0,
        combo: 0,
        over: false,
        started: false
      };
      particles = [];
      debris = [];
      banners = [];
      camY = 0;
      camTarget = 0;
      shake = 0;
      flash = 0;
      overTimer = 0;
      spawnMoving();
    }

    function topBlock() {
      return state.blocks[state.blocks.length - 1];
    }

    function spawnMoving() {
      var top = topBlock();
      var speed = 260 + Math.min(state.placed * 20, 480); // px/s, ramps up
      var dir = rng() < 0.5 ? -1 : 1;
      state.moving = {
        x: W / 2 - top.w / 2 + (rng() * 2 - 1) * 320,
        y: top.y - BLOCK_H - 150,
        w: top.w,
        vx: speed * dir,
        i: state.placed + 1
      };
      state.falling = null;
    }

    function addBanner(text, sub, color) {
      banners.push({ text: text, sub: sub || '', color: color || '#ffffff', age: 0, life: 1.1 });
    }

    function burst(x, y, color, n) {
      for (var k = 0; k < n; k++) {
        var a = rng() * Math.PI * 2;
        var sp = 180 + rng() * 520;
        particles.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 260,
          age: 0, life: 0.5 + rng() * 0.5, size: 6 + rng() * 12, color: color
        });
      }
    }

    function drop() {
      if (!state || state.over || state.falling || !state.moving) return;
      state.falling = state.moving;
      state.falling.vy = 0;
      state.moving = null;
      state.started = true;
    }

    function landBlock() {
      var f = state.falling;
      var top = topBlock();
      var landY = top.y - BLOCK_H;
      var left = Math.max(f.x, top.x);
      var right = Math.min(f.x + f.w, top.x + top.w);
      var overlap = right - left;
      if (overlap <= 0) {
        // Missed the tower entirely: the block keeps falling, run ends.
        debris.push({ x: f.x, y: landY, w: f.w, vy: 200, vx: f.vx * 0.4, rot: 0, vr: (rng() - 0.5) * 3, age: 0, i: f.i, ghost: true });
        state.falling = null;
        gameOver();
        return;
      }
      var dx = (f.x + f.w / 2) - (top.x + top.w / 2);
      var perfect = Math.abs(dx) <= PERFECT_TOL;
      var placed;
      if (perfect) {
        placed = { x: top.x, y: landY, w: top.w, i: f.i };
        state.combo += 1;
        var bonus = 50 * state.combo;
        state.score += 100 + bonus;
        flash = 1;
        addBanner('PERFECT!', state.combo > 1 ? 'COMBO x' + state.combo : 'SNAPPED!', '#4ade80');
        burst(f.x + f.w / 2, landY, '#4ade80', 26);
        burst(f.x + f.w / 2, landY, '#facc15', 14);
      } else {
        placed = { x: left, y: landY, w: overlap, i: f.i };
        state.combo = 0;
        state.score += 100;
        // The overhang tumbles away.
        if (f.x < top.x) {
          debris.push({ x: f.x, y: landY, w: top.x - f.x, vy: 60, vx: -160, rot: 0, vr: -2.2, age: 0, i: f.i });
        }
        if (f.x + f.w > top.x + top.w) {
          debris.push({ x: top.x + top.w, y: landY, w: f.x + f.w - (top.x + top.w), vy: 60, vx: 160, rot: 0, vr: 2.2, age: 0, i: f.i });
        }
        shake = 10;
        burst(f.x + f.w / 2, landY, '#ffffff', 8);
      }
      state.blocks.push(placed);
      state.placed += 1;
      state.falling = null;
      if (state.placed % 5 === 0) {
        addBanner('LEVEL UP', state.placed + ' BLOCKS HIGH', '#facc15');
      }
      camTarget = Math.max(0, (GROUND_Y - state.placed * BLOCK_H) - 700);
      spawnMoving();
    }

    function gameOver() {
      state.over = true;
      overTimer = 0;
      overCount += 1;
      if (state.score > best) best = state.score;
      addBanner('TOWER FELL!', state.placed + ' blocks  -  score ' + state.score, '#f87171');
    }

    // Plain window check: the simulation below runs in fixed 1/60 s substeps,
    // so the block is examined often enough to never tunnel past the window,
    // whatever the display frame rate is while recording.
    function botStep() {
      if (!demo || !state || state.over || !state.moving) return;
      var m = state.moving;
      var top = topBlock();
      var dx = (m.x + m.w / 2) - (top.x + top.w / 2);
      var threshold = 5 + rng() * 9;
      var closing = (dx > 0 && m.vx < 0) || (dx < 0 && m.vx > 0) || Math.abs(dx) < 4;
      if (Math.abs(dx) <= threshold && closing) drop();
    }

    // One fixed simulation step. update() below runs this in 1/60 s substeps so
    // the game plays identically at any display frame rate: while Playwright
    // records at 1080x1920 the rAF interval stretches past 50 ms, and a single
    // big step would let the sliding block jump clean over the bot's window.
    function stepSim(dt) {
      if (!state) return;
      if (state.over) {
        overTimer += dt;
        if (demo && overTimer > 1.4) reset();
        return;
      }
      if (state.moving) {
        var m = state.moving;
        m.x += m.vx * dt;
        var minX = 60, maxX = W - 60 - m.w;
        if (m.x < minX) { m.x = minX; m.vx = Math.abs(m.vx); }
        if (m.x > maxX) { m.x = maxX; m.vx = -Math.abs(m.vx); }
        botStep();
      }
      if (state.falling) {
        var f = state.falling;
        f.vy += GRAVITY * dt;
        f.y += f.vy * dt;
        var top = topBlock();
        if (f.y >= top.y - BLOCK_H) {
          f.y = top.y - BLOCK_H;
          landBlock();
        }
      }
    }

    function update(dt) {
      elapsed += dt;
      if (flash > 0) flash = Math.max(0, flash - dt * 2.2);
      if (shake > 0) shake = Math.max(0, shake - dt * 30);
      camY = lerp(camY, camTarget, Math.min(1, dt * 3.2));

      for (var i = banners.length - 1; i >= 0; i--) {
        banners[i].age += dt;
        if (banners[i].age > banners[i].life) banners.splice(i, 1);
      }
      for (var j = particles.length - 1; j >= 0; j--) {
        var p = particles[j];
        p.age += dt;
        p.vy += 1400 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.age > p.life) particles.splice(j, 1);
      }
      for (var k = debris.length - 1; k >= 0; k--) {
        var d = debris[k];
        d.age += dt;
        d.vy += 2600 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.rot += d.vr * dt;
        if (d.age > 1.6) debris.splice(k, 1);
      }

      var steps = Math.max(1, Math.ceil(dt / (1 / 60)));
      var sdt = dt / steps;
      for (var s = 0; s < steps; s++) stepSim(sdt);
    }

    function drawBlock(x, y, w, i, alpha) {
      if (w <= 0) return;
      ctx.save();
      if (alpha !== undefined) ctx.globalAlpha = alpha;
      ctx.fillStyle = blockColor(i);
      ctx.fillRect(x, y, w, BLOCK_H);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x, y, w, 16);
      ctx.fillStyle = blockEdge(i);
      ctx.fillRect(x, y + BLOCK_H - 10, w, 10);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1.5, y + 1.5, w - 3, BLOCK_H - 3);
      ctx.restore();
    }

    function draw() {
      ctx.save();
      ctx.clearRect(0, 0, W, H);
      // Sky: pre-rendered once (see bgCanvas), screen space, never pans.
      ctx.drawImage(bgCanvas, 0, 0);

      var shX = shake > 0 ? (rng() - 0.5) * shake : 0;
      var shY = shake > 0 ? (rng() - 0.5) * shake : 0;
      ctx.translate(shX, shY - camY);

      // Ground.
      ctx.fillStyle = '#0a0e20';
      ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(0, GROUND_Y, W, 6);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      for (var gx = 40; gx < W; gx += 120) ctx.fillRect(gx, GROUND_Y + 40, 60, 4);

      // Placed blocks.
      for (var b = 0; b < state.blocks.length; b++) {
        var blk = state.blocks[b];
        drawBlock(blk.x, blk.y, blk.w, blk.i);
      }
      // Guide line from the moving block down to the tower.
      if (state.moving) {
        ctx.save();
        ctx.setLineDash([14, 14]);
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 3;
        var mx = state.moving.x + state.moving.w / 2;
        ctx.beginPath();
        ctx.moveTo(mx, state.moving.y + BLOCK_H);
        ctx.lineTo(mx, topBlock().y);
        ctx.stroke();
        ctx.restore();
        drawBlock(state.moving.x, state.moving.y, state.moving.w, state.moving.i, 0.92);
      }
      if (state.falling) {
        drawBlock(state.falling.x, state.falling.y, state.falling.w, state.falling.i);
      }
      // Debris.
      for (var d = 0; d < debris.length; d++) {
        var db = debris[d];
        ctx.save();
        ctx.translate(db.x + db.w / 2, db.y + BLOCK_H / 2);
        ctx.rotate(db.rot);
        ctx.globalAlpha = Math.max(0, 1 - db.age / 1.6);
        drawBlock(-db.w / 2, -BLOCK_H / 2, db.w, db.i);
        ctx.restore();
      }
      // Particles.
      for (var p = 0; p < particles.length; p++) {
        var pt = particles[p];
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - pt.age / pt.life);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
        ctx.restore();
      }
      ctx.restore();

      // Perfect flash vignette.
      if (flash > 0) {
        ctx.save();
        ctx.globalAlpha = flash * 0.18;
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }

      // HUD (screen space).
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '700 34px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText('S T A C K !', W / 2, 120);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 120px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(String(state.score), W / 2, 250);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.font = '700 36px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(state.placed + ' BLOCKS HIGH' + (best > 0 ? '   -   BEST ' + best : ''), W / 2, 310);
      if (state.combo > 1) {
        ctx.save();
        ctx.fillStyle = '#facc15';
        ctx.font = '700 52px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText('COMBO x' + state.combo, W / 2, 400);
        ctx.restore();
      }
      // Banners.
      for (var bn = 0; bn < banners.length; bn++) {
        var bar = banners[bn];
        var a = bar.age < 0.15 ? bar.age / 0.15 : (bar.age > bar.life - 0.3 ? Math.max(0, (bar.life - bar.age) / 0.3) : 1);
        ctx.save();
        ctx.globalAlpha = a;
        var pop = 1 + Math.max(0, 0.25 - bar.age) * 0.9;
        // Stack concurrent banners so PERFECT! and LEVEL UP never print on top
        // of each other when they fire on the same landing.
        ctx.translate(W / 2, 880 + bn * 180);
        ctx.scale(pop, pop);
        ctx.fillStyle = bar.color;
        ctx.font = '700 110px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText(bar.text, 0, 0);
        if (bar.sub) {
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.font = '700 40px "JetBrains Mono", ui-monospace, monospace';
          ctx.fillText(bar.sub, 0, 70);
        }
        ctx.restore();
      }
      if (state.over && !demo) {
        ctx.save();
        ctx.fillStyle = 'rgba(5,8,20,0.72)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#f87171';
        ctx.font = '700 120px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText('TOWER FELL!', W / 2, 900);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 48px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText(state.placed + ' blocks  -  score ' + state.score, W / 2, 990);
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.font = '700 40px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText('tap to play again', W / 2, 1080);
        ctx.restore();
      }
      if (!state.started && !demo) {
        ctx.save();
        ctx.fillStyle = 'rgba(5,8,20,0.55)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 64px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText('tap, click or Space', W / 2, 900);
        ctx.fillText('to drop the block', W / 2, 990);
        ctx.restore();
      }
    }

    var last = null;
    function frame(now) {
      if (!running) return;
      if (last === null) last = now;
      var dt = Math.min(0.08, (now - last) / 1000) * timeScale;
      last = now;
      update(dt);
      draw();
      requestAnimationFrame(frame);
    }

    reset();
    requestAnimationFrame(frame);

    canvas.addEventListener('pointerdown', function () {
      if (state.over && !demo) { reset(); return; }
      drop();
    });

    return {
      getState: function () {
        return {
          score: state.score, placed: state.placed, combo: state.combo,
          best: best, over: state.over, overCount: overCount, elapsed: elapsed
        };
      },
      drop: drop,
      reset: reset,
      stop: function () { running = false; }
    };
  }

  window.STACK = { createGame: createGame };
})();
