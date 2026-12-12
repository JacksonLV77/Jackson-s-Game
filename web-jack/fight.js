/* RooftopFight — classic script, no imports.
   Slapstick rooftop for WEB JACK. No clock, no gore.
   The cartoon bomb is a prop and never explodes.
   Attaches window.RooftopFight. */
(function (root) {
  'use strict';

  var TIP_DROP = 6;
  var STAND_FORWARD = 15;
  // Facing +Z, a negative X pitch tips the rear down so the butt leads.
  var BUTT_PITCH = -Math.PI * 0.85;
  var STUMBLE_SPEED = 8;
  var YANK_SPEED = 15;
  var FALL_GRAVITY = 30;
  var FALL_MAX_SPEED = 14;
  var KICK_RATE = 7;
  var KICK_CYCLES = 3;
  var HITS = { punch: 12, zap: 18, yank: 24, pistol: 10, shotgun: 28, rifle: 4 };

  function three() {
    return root.THREE;
  }

  function coord(n, fallback) {
    return typeof n === 'number' && isFinite(n) ? n : fallback;
  }

  function clamp(n, a, b) {
    return n < a ? a : n > b ? b : n;
  }

  function makeVec(x, y, z) {
    var T = three();
    if (T && typeof T.Vector3 === 'function') return new T.Vector3(x || 0, y || 0, z || 0);
    return { x: x || 0, y: y || 0, z: z || 0 };
  }

  function makeEuler() {
    var T = three();
    if (T && typeof T.Euler === 'function') return new T.Euler(0, 0, 0, 'XYZ');
    return { x: 0, y: 0, z: 0, order: 'XYZ' };
  }

  function setVec(v, x, y, z) {
    if (!v) return;
    if (typeof v.set === 'function') v.set(x, y, z);
    else {
      v.x = x;
      v.y = y;
      v.z = z;
    }
  }

  function mat(T, color, extra) {
    var opts = { color: color };
    if (extra) {
      for (var k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k)) opts[k] = extra[k];
      }
    }
    return new T.MeshBasicMaterial(opts);
  }

  function addMesh(T, parent, geometry, material, x, y, z) {
    var mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  function addBox(T, parent, w, h, d, x, y, z, color, extra) {
    return addMesh(T, parent, new T.BoxGeometry(w, h, d), mat(T, color, extra), x, y, z);
  }

  function layoutOf(arena) {
    var pos = arena && arena.platformMesh && arena.platformMesh.position;
    var x = coord(pos && pos.x, 0);
    var y = coord(pos && pos.y, 0);
    var z = coord(pos && pos.z, 0);
    var drop = arena && typeof arena.tipDrop === 'number' ? arena.tipDrop : TIP_DROP;
    var stand = arena && typeof arena.standForward === 'number' ? arena.standForward : STAND_FORWARD;
    return {
      center: { x: x, y: y, z: z },
      tip: { x: x, y: y - drop, z: z },
      stand: { x: x, y: y, z: z + stand }
    };
  }

  function buildBomb(T) {
    var bomb = new T.Group();
    bomb.name = 'cartoonBomb';
    bomb.userData = { explodes: false, part: 'bomb' };

    var bodyY = 3.15;
    var body = addMesh(
      T,
      bomb,
      new T.SphereGeometry(2.7, 24, 18),
      mat(T, 0x2c2a33),
      0,
      bodyY,
      0
    );
    body.name = 'bombBody';

    addMesh(T, bomb, new T.SphereGeometry(1.15, 16, 12), mat(T, 0x4a4754), 0.2, bodyY + 0.7, 1.7);

    var band = addMesh(
      T,
      bomb,
      new T.TorusGeometry(2.55, 0.28, 8, 20),
      mat(T, 0xffd84a),
      0,
      bodyY,
      0
    );
    band.rotation.x = Math.PI / 2;

    addMesh(T, bomb, new T.SphereGeometry(0.55, 12, 10), mat(T, 0xfffaf0), -0.7, bodyY + 0.85, 2.25);
    addMesh(T, bomb, new T.SphereGeometry(0.55, 12, 10), mat(T, 0xfffaf0), 0.7, bodyY + 0.85, 2.25);
    addMesh(T, bomb, new T.SphereGeometry(0.2, 10, 8), mat(T, 0x1b1b1b), -0.7, bodyY + 0.85, 2.68);
    addMesh(T, bomb, new T.SphereGeometry(0.2, 10, 8), mat(T, 0x1b1b1b), 0.7, bodyY + 0.85, 2.68);
    addMesh(T, bomb, new T.SphereGeometry(0.38, 10, 8), mat(T, 0xff8fab), -1.35, bodyY + 0.15, 2.05);
    addMesh(T, bomb, new T.SphereGeometry(0.38, 10, 8), mat(T, 0xff8fab), 1.35, bodyY + 0.15, 2.05);

    var smile = addMesh(
      T,
      bomb,
      new T.TorusGeometry(0.62, 0.11, 8, 14, Math.PI),
      mat(T, 0xff5d7a),
      0,
      bodyY - 0.35,
      2.45
    );
    smile.rotation.z = Math.PI;
    smile.rotation.x = 0.15;

    var fuse = addMesh(
      T,
      bomb,
      new T.CylinderGeometry(0.1, 0.1, 1.15, 8),
      mat(T, 0x6b4a2b),
      0.55,
      bodyY + 2.85,
      0
    );
    fuse.rotation.z = -0.7;

    var curl = [
      [0.95, bodyY + 3.35, 0.05],
      [1.25, bodyY + 3.7, 0.15],
      [1.15, bodyY + 4.1, 0.05],
      [0.75, bodyY + 4.3, -0.05]
    ];
    for (var i = 0; i < curl.length; i++) {
      addMesh(T, bomb, new T.SphereGeometry(0.16, 8, 8), mat(T, 0x6b4a2b), curl[i][0], curl[i][1], curl[i][2]);
    }
    var pom = addMesh(
      T,
      bomb,
      new T.SphereGeometry(0.32, 10, 8),
      mat(T, 0xfff3a0),
      0.55,
      bodyY + 4.45,
      -0.05
    );
    pom.name = 'unlitFuse';
    pom.userData.lit = false;

    addMesh(T, bomb, new T.CylinderGeometry(0.55, 0.7, 0.45, 12), mat(T, 0x3a3642), -0.95, 0.22, 0.35);
    addMesh(T, bomb, new T.CylinderGeometry(0.55, 0.7, 0.45, 12), mat(T, 0x3a3642), 0.95, 0.22, 0.35);
    return bomb;
  }

  function addRailing(T, parent, half) {
    var yPost = 0.8;
    var corners = [
      [-half, -half, half, -half],
      [half, -half, half, half],
      [half, half, -half, half],
      [-half, half, -half, -half]
    ];
    for (var e = 0; e < corners.length; e++) {
      var x0 = corners[e][0];
      var z0 = corners[e][1];
      var x1 = corners[e][2];
      var z1 = corners[e][3];
      var dx = x1 - x0;
      var dz = z1 - z0;
      var len = Math.sqrt(dx * dx + dz * dz) || 1;
      var mx = (x0 + x1) / 2;
      var mz = (z0 + z1) / 2;
      var yaw = Math.atan2(-dz, dx);
      var top = addBox(T, parent, len, 0.22, 0.22, mx, 1.5, mz, 0xffd84a);
      var mid = addBox(T, parent, len, 0.18, 0.18, mx, 0.75, mz, 0x7ec8ff);
      top.rotation.y = yaw;
      mid.rotation.y = yaw;
      top.name = 'rail';
      mid.name = 'rail';
      var posts = Math.max(2, Math.round(len / 5));
      for (var i = 0; i < posts; i++) {
        var t = i / posts;
        var post = addBox(T, parent, 0.28, 1.6, 0.28, x0 + dx * t, yPost, z0 + dz * t, 0x2f6fed);
        post.name = 'railPost';
      }
    }
  }

  function buildArena(scene, origin) {
    var T = three();
    if (!T) throw new Error('RooftopFight.buildArena needs THREE on window');
    if (!scene || typeof scene.add !== 'function') {
      throw new Error('RooftopFight.buildArena needs a scene with add()');
    }

    var ox = coord(origin && origin.x, 0);
    var oy = coord(origin && origin.y, 0);
    var oz = coord(origin && origin.z, 0);
    var outer = 20;
    var hole = 8;
    var deckH = 1.15;
    var deckY = -deckH / 2;
    var side = outer - hole;

    var platform = new T.Group();
    platform.name = 'rooftopPlatform';
    platform.position.set(ox, oy, oz);
    platform.userData = { part: 'platform', tipDrop: TIP_DROP, standForward: STAND_FORWARD };

    var decks = [
      [outer * 2, deckH, side, 0, deckY, -(hole + side / 2)],
      [outer * 2, deckH, side, 0, deckY, hole + side / 2],
      [side, deckH, hole * 2, -(hole + side / 2), deckY, 0],
      [side, deckH, hole * 2, hole + side / 2, deckY, 0]
    ];
    for (var d = 0; d < decks.length; d++) {
      var slab = addBox(
        T,
        platform,
        decks[d][0],
        decks[d][1],
        decks[d][2],
        decks[d][3],
        decks[d][4],
        decks[d][5],
        0xf0c27a
      );
      slab.name = 'deck';
    }

    var curb = 0.55;
    var curbY = 0.22;
    addBox(T, platform, hole * 2 + curb, 0.44, curb, 0, curbY, hole, 0xfffdf6).name = 'curb';
    addBox(T, platform, hole * 2 + curb, 0.44, curb, 0, curbY, -hole, 0xfffdf6).name = 'curb';
    addBox(T, platform, curb, 0.44, hole * 2, -hole, curbY, 0, 0xfffdf6).name = 'curb';
    addBox(T, platform, curb, 0.44, hole * 2, hole, curbY, 0, 0xfffdf6).name = 'curb';

    addRailing(T, platform, outer - 0.4);

    var glassMeshes = [];
    var panes = 4;
    var paneW = 3.4;
    var gap = 0.18;
    var span = panes * paneW + (panes - 1) * gap;
    var start = -span / 2 + paneW / 2;
    var glassExtra = {
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      side: T.DoubleSide != null ? T.DoubleSide : 2
    };
    for (var ix = 0; ix < panes; ix++) {
      for (var iz = 0; iz < panes; iz++) {
        var pane = addBox(
          T,
          platform,
          paneW,
          0.14,
          paneW,
          start + ix * (paneW + gap),
          0.04,
          start + iz * (paneW + gap),
          0xb9f3ff,
          glassExtra
        );
        pane.name = 'skylightPane';
        pane.userData = { part: 'glass', shattered: false };
        pane.renderOrder = 2;
        glassMeshes.push(pane);
      }
    }

    var coneH = 6.5;
    var coneR = 2.4;
    var capR = 1.25;
    var capSink = 0.5;
    var bluntTopLocal = coneH / 2 - capSink + capR;
    var coneCenterY = -TIP_DROP - bluntTopLocal;

    var spike = addMesh(
      T,
      platform,
      new T.ConeGeometry(coneR, coneH, 20),
      mat(T, 0xff7a3c),
      0,
      coneCenterY,
      0
    );
    spike.name = 'bluntSpike';
    spike.userData = { part: 'spike', shape: 'cone', blunt: true };

    var cap = addMesh(
      T,
      spike,
      new T.SphereGeometry(capR, 18, 14),
      mat(T, 0xfff1d0),
      0,
      coneH / 2 - capSink,
      0
    );
    cap.name = 'bluntCap';

    var pedestal = addMesh(
      T,
      spike,
      new T.CylinderGeometry(3.1, 3.3, 0.7, 20),
      mat(T, 0x3ec6ff),
      0,
      -coneH / 2 - 0.35,
      0
    );
    pedestal.name = 'spikeBase';

    function radiusAt(localY) {
      var fromBase = (localY + coneH / 2) / coneH;
      return coneR * (1 - fromBase);
    }
    var stripeY = [-1.15, 0.85];
    for (var s = 0; s < stripeY.length; s++) {
      var ring = addMesh(
        T,
        spike,
        new T.TorusGeometry(Math.max(0.4, radiusAt(stripeY[s])), 0.12, 6, 16),
        mat(T, 0xffd84a),
        0,
        stripeY[s],
        0
      );
      ring.rotation.x = Math.PI / 2;
      ring.name = 'spikeStripe';
    }

    var bomb = buildBomb(T);
    bomb.position.set(-15, 0, -15);
    bomb.rotation.y = Math.PI / 4;
    platform.add(bomb);

    scene.add(platform);

    var hornStandPos = makeVec(ox, oy, oz + STAND_FORWARD);
    var glassCenter = makeVec(ox, oy, oz);
    var spikeTip = makeVec(ox, oy - TIP_DROP, oz);

    return {
      platformMesh: platform,
      glassMeshes: glassMeshes,
      spike: spike,
      bomb: bomb,
      hornStandPos: hornStandPos,
      glassCenter: glassCenter,
      spikeTip: spikeTip,
      tipDrop: TIP_DROP,
      standForward: STAND_FORWARD
    };
  }

  function makeBoss(maxHp) {
    var max = typeof maxHp === 'number' && isFinite(maxHp) ? Math.max(0, maxHp) : 100;
    return {
      hp: max,
      maxHp: max,
      phase: 'fight',
      pos: makeVec(0, 0, 0),
      vel: makeVec(0, 0, 0),
      rotation: makeEuler(),
      rotX: 0,
      yanked: false,
      legKick: 0,
      shattered: false,
      fallFromY: null,
      kickPhase: 0
    };
  }

  function hitBoss(state, kind) {
    if (!state || state.phase !== 'fight') return state;
    var key = String(kind || '').toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(HITS, key)) return state;
    if (key === 'yank') state.yanked = true;
    var hp = typeof state.hp === 'number' && isFinite(state.hp) ? state.hp : 0;
    state.hp = Math.max(0, hp - HITS[key]);
    if (state.hp <= 0) {
      state.hp = 0;
      state.phase = 'stumble';
    }
    return state;
  }

  function shatterGlass(glassMeshes) {
    if (!glassMeshes || !glassMeshes.length) return glassMeshes || [];
    for (var i = 0; i < glassMeshes.length; i++) {
      var mesh = glassMeshes[i];
      if (!mesh) continue;
      if (mesh.rotation) {
        mesh.rotation.x = ((i % 5) - 2) * 0.45;
        mesh.rotation.y = ((i % 3) - 1) * 0.3;
        mesh.rotation.z = ((i % 7) - 3) * 0.35;
      }
      if (mesh.position) {
        mesh.position.y -= 0.35 + (i % 4) * 0.08;
        mesh.position.x += i % 2 === 0 ? -0.22 : 0.22;
        mesh.position.z += i % 3 === 0 ? -0.16 : 0.12;
      }
      var list = mesh.material ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
      for (var m = 0; m < list.length; m++) {
        if (!list[m]) continue;
        list[m].transparent = true;
        list[m].opacity = 0;
      }
      mesh.visible = false;
      if (mesh.userData) mesh.userData.shattered = true;
    }
    return glassMeshes;
  }

  function syncRot(state) {
    state.rotX = state.rotation ? state.rotation.x : 0;
  }

  function stepBoss(state, arena, dt) {
    if (!state) return state;
    if (!state.pos) state.pos = makeVec(0, 0, 0);
    if (!state.vel) state.vel = makeVec(0, 0, 0);
    if (!state.rotation) state.rotation = makeEuler();

    var step = Number(dt);
    if (!isFinite(step) || step < 0) step = 0;
    if (step > 0.1) step = 0.1;

    if (state.phase === 'done') {
      setVec(state.vel, 0, 0, 0);
      return state;
    }
    if (state.phase === 'fight') return state;

    var place = layoutOf(arena || {});
    var center = place.center;
    var tip = place.tip;

    if (state.phase === 'stumble') {
      var dx = center.x - state.pos.x;
      var dz = center.z - state.pos.z;
      var dist = Math.sqrt(dx * dx + dz * dz);
      var speed = state.yanked ? YANK_SPEED : STUMBLE_SPEED;
      if (dist <= 0.4) {
        state.pos.x = center.x;
        state.pos.y = center.y;
        state.pos.z = center.z;
        setVec(state.vel, 0, 0, 0);
        state.rotation.x = 0;
        state.rotation.z = 0;
        state.fallFromY = state.pos.y;
        state.phase = 'fall';
        if (!state.shattered) {
          shatterGlass(arena && arena.glassMeshes);
          state.shattered = true;
        }
      } else {
        var nx = dx / dist;
        var nz = dz / dist;
        var travel = Math.min(dist, speed * step);
        state.pos.x += nx * travel;
        state.pos.z += nz * travel;
        state.pos.y += (center.y - state.pos.y) * Math.min(1, step * 6);
        setVec(state.vel, nx * speed, 0, nz * speed);
        state.rotation.x = 0;
        state.rotation.z = 0;
      }
      syncRot(state);
    }

    if (state.phase === 'fall') {
      if (!state.shattered) {
        shatterGlass(arena && arena.glassMeshes);
        state.shattered = true;
      }
      if (typeof state.fallFromY !== 'number') state.fallFromY = state.pos.y;
      state.pos.x = tip.x;
      state.pos.z = tip.z;
      state.vel.x = 0;
      state.vel.z = 0;
      state.vel.y = Math.max(-FALL_MAX_SPEED, (state.vel.y || 0) - FALL_GRAVITY * step);
      state.pos.y += state.vel.y * step;

      var span = state.fallFromY - tip.y;
      var t = span > 0.001 ? clamp((state.fallFromY - state.pos.y) / span, 0, 1) : 1;
      var lead = t * t * (3 - 2 * t);
      state.rotation.x = BUTT_PITCH * lead;
      state.rotation.y = 0;
      state.rotation.z = Math.sin(t * Math.PI) * 0.22;
      state.legKick = lead * 0.25;

      if (state.pos.y <= tip.y || t >= 1) {
        state.pos.x = tip.x;
        state.pos.y = tip.y;
        state.pos.z = tip.z;
        setVec(state.vel, 0, 0, 0);
        state.rotation.x = BUTT_PITCH;
        state.rotation.z = 0;
        state.legKick = 0;
        state.kickPhase = 0;
        state.phase = 'stuck';
      }
      syncRot(state);
    }

    if (state.phase === 'stuck') {
      state.pos.x = tip.x;
      state.pos.y = tip.y;
      state.pos.z = tip.z;
      setVec(state.vel, 0, 0, 0);
      state.rotation.x = BUTT_PITCH;
      state.kickPhase = (state.kickPhase || 0) + KICK_RATE * step;
      state.legKick = 0.5 - 0.5 * Math.cos(state.kickPhase);
      state.rotation.z = (state.legKick - 0.5) * 0.45;
      if (state.kickPhase >= Math.PI * 2 * KICK_CYCLES) {
        state.phase = 'done';
        state.legKick = 0.7;
        state.rotation.z = (0.7 - 0.5) * 0.45;
        setVec(state.vel, 0, 0, 0);
      }
      syncRot(state);
    }

    return state;
  }

  function uiHtml() {
    return (
      '<div id="startScreen" style="position:fixed;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;background:linear-gradient(#79d2ff,#ffe7a3);font-family:Trebuchet MS,Segoe UI,sans-serif;color:#14315c;text-align:center;">' +
        '<div style="width:min(640px,100%);background:#fffdf6;border:8px solid #1d4e89;border-radius:28px;padding:28px 22px 32px;box-shadow:0 12px 0 #1d4e89;box-sizing:border-box;">' +
          '<h1 style="margin:0 0 10px;font-size:clamp(2.8rem,9vw,4.4rem);line-height:0.95;letter-spacing:0.03em;color:#ff3b6b;">WEB JACK</h1>' +
          '<p id="objective" style="margin:0 0 16px;font-size:clamp(1.35rem,4vw,1.9rem);font-weight:800;line-height:1.25;color:#14315c;">Stop Big Horn. Save Miami.</p>' +
          '<div id="controlsHelp" style="margin:0 auto 8px;max-width:440px;text-align:left;font-size:clamp(1.2rem,3.4vw,1.45rem);font-weight:700;line-height:1.45;color:#14315c;">' +
            '<div>Punch — a big soft bonk</div>' +
            '<div>Zap — a silly spark</div>' +
            '<div>Yank — tug Big Horn to the glass</div>' +
            '<div style="margin-top:8px;font-weight:800;">No clock. Take your time.</div>' +
            '<div>The big bomb never blows up.</div>' +
          '</div>' +
          '<div id="arrowHint" style="margin:14px 0 18px;font-weight:800;color:#14315c;">' +
            '<div style="font-size:clamp(2rem,7vw,2.8rem);letter-spacing:0.18em;line-height:1;">← ↑ ↓ →</div>' +
            '<div style="font-size:clamp(1.2rem,3.5vw,1.5rem);">Arrow keys move you.</div>' +
          '</div>' +
          '<button id="playBtn" type="button" style="appearance:none;cursor:pointer;min-height:72px;min-width:220px;padding:12px 40px;border:4px solid #0d5c34;border-radius:999px;background:#19a15a;color:#ffffff;font:800 clamp(1.4rem,4vw,2rem) Trebuchet MS,Segoe UI,sans-serif;">Play</button>' +
        '</div>' +
      '</div>' +
      '<button id="againBtn" type="button" hidden style="position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:45;appearance:none;cursor:pointer;min-height:72px;min-width:220px;padding:12px 36px;border:4px solid #8a4b00;border-radius:999px;background:#ff8a00;color:#1a1a1a;font:800 clamp(1.3rem,4vw,1.8rem) Trebuchet MS,Segoe UI,sans-serif;">Play Again</button>' +
      '<div id="savedBanner" hidden style="position:fixed;left:50%;top:8vh;transform:translateX(-50%);z-index:40;max-width:92vw;padding:16px 28px;border:6px solid #1d4e89;border-radius:20px;background:#ffe566;color:#14315c;font:900 clamp(2rem,7vw,3.4rem) Trebuchet MS,Segoe UI,sans-serif;letter-spacing:0.02em;text-align:center;">MIAMI SAVED!</div>' +
      '<div id="yeowch" hidden style="position:fixed;left:50%;top:42%;transform:translate(-50%,-50%) rotate(-6deg);z-index:50;pointer-events:none;color:#ff3b6b;font:900 clamp(4rem,16vw,8rem) Trebuchet MS,Segoe UI,sans-serif;letter-spacing:0.04em;text-shadow:0 6px 0 #fffdf6, 0 0 0 #14315c;">YEOWCH!</div>'
    );
  }

  var api = {
    buildArena: buildArena,
    makeBoss: makeBoss,
    hitBoss: hitBoss,
    stepBoss: stepBoss,
    shatterGlass: shatterGlass,
    uiHtml: uiHtml
  };

  root.RooftopFight = api;
  if (typeof window !== 'undefined') window.RooftopFight = api;
})(typeof window !== 'undefined' ? window : globalThis);
