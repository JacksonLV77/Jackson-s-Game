/*
 * Drop 1 look: golden sunset, time of day, textures, palms, skyline, graphics.
 * Classic script. Expects THREE. Public API: window.Drop1Look
 */
(function () {
  'use strict';

  var T = window.THREE;
  var scene = null;
  var renderer = null;
  var sun = null;
  var hemi = null;
  var sky = null;
  var clock = 0.62;
  var gfx = 'auto';
  var applied = '';
  var extras = [];
  var neonMats = [];
  var OX = 18;
  var OZ = -68;
  var CELL = 34;

  function canvasTex(draw, size) {
    var c = document.createElement('canvas');
    c.width = c.height = size || 128;
    draw(c.getContext('2d'), c.width);
    var tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  function stucco(hex) {
    return canvasTex(function (g, s) {
      var r = (hex >> 16) & 255;
      var gv = (hex >> 8) & 255;
      var b = hex & 255;
      g.fillStyle = 'rgb(' + r + ',' + gv + ',' + b + ')';
      g.fillRect(0, 0, s, s);
      var i;
      for (i = 0; i < 420; i++) {
        var n = (Math.sin(i * 12.1 + hex) * 43758.5) % 1;
        if (n < 0) n += 1;
        g.fillStyle = 'rgba(0,0,0,' + (0.04 + n * 0.08) + ')';
        g.fillRect((n * 97 + i * 13) % s, (n * 53 + i * 7) % s, 2, 2);
      }
      g.strokeStyle = 'rgba(255,255,255,0.08)';
      g.strokeRect(2, 2, s - 4, s - 4);
    }, 128);
  }

  function asphalt() {
    return canvasTex(function (g, s) {
      g.fillStyle = '#3a3e44';
      g.fillRect(0, 0, s, s);
      var i;
      for (i = 0; i < 800; i++) {
        var n = ((Math.sin(i * 19.7) * 9999) % 1 + 1) % 1;
        g.fillStyle = n > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
        g.fillRect((n * 80 + i * 11) % s, (n * 40 + i * 17) % s, 2, 1);
      }
    }, 128);
  }

  function windowGrid() {
    return canvasTex(function (g, s) {
      g.fillStyle = '#2a3340';
      g.fillRect(0, 0, s, s);
      var x;
      var y;
      for (y = 8; y < s - 8; y += 18) {
        for (x = 8; x < s - 8; x += 16) {
          g.fillStyle = ((x + y) % 36 === 0) ? '#f3d36b' : '#8eb4c9';
          g.fillRect(x, y, 8, 10);
        }
      }
    }, 128);
  }

  function findSun(sc) {
    var i;
    for (i = 0; i < sc.children.length; i++) {
      if (sc.children[i].isDirectionalLight) return sc.children[i];
      if (sc.children[i].isHemisphereLight) hemi = sc.children[i];
    }
    return null;
  }

  function applyTextures(sc) {
    var road = asphalt();
    road.repeat.set(18, 18);
    sc.traverse(function (obj) {
      if (!obj.isMesh || !obj.material || !obj.material.color) return;
      if (obj.userData && obj.userData.kind === 'ground' && !obj.material.map) {
        obj.material.map = road;
        obj.material.needsUpdate = true;
      }
      if (obj.userData && obj.userData.kind === 'building' && !obj.userData.dropTex) {
        var hex = obj.material.color.getHex();
        obj.material = obj.material.clone();
        obj.material.map = stucco(hex);
        obj.material.needsUpdate = true;
        obj.userData.dropTex = 1;
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }

  function palm(x, z, h) {
    var g = new T.Group();
    var trunk = new T.Mesh(
      new T.CylinderGeometry(0.14, 0.22, h, 7),
      new T.MeshLambertMaterial({ color: 0x6b4a32, map: stucco(0x6b4a32) })
    );
    trunk.position.y = h / 2;
    trunk.castShadow = true;
    g.add(trunk);
    var i;
    for (i = 0; i < 7; i++) {
      var frond = new T.Mesh(
        new T.BoxGeometry(0.18, 0.06, 1.7),
        new T.MeshLambertMaterial({ color: 0x2f8a45 })
      );
      frond.position.set(0, h - 0.1, 0.7);
      frond.rotation.y = (i / 7) * Math.PI * 2;
      frond.rotation.x = 0.45;
      g.add(frond);
    }
    g.position.set(x, 0.02, z);
    g.userData.decorative = true;
    scene.add(g);
    extras.push(g);
  }

  function house(x, z, w, d, h, color, yaw) {
    var mesh = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      new T.MeshLambertMaterial({ color: color, map: stucco(color) })
    );
    mesh.position.set(x, h / 2, z);
    mesh.rotation.y = yaw || 0;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.kind = 'building';
    scene.add(mesh);
    extras.push(mesh);
    var roof = new T.Mesh(
      new T.ConeGeometry(Math.max(w, d) * 0.72, 1.3, 4),
      new T.MeshLambertMaterial({ color: 0x6e4032 })
    );
    roof.position.set(x, h + 0.55, z);
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    scene.add(roof);
    extras.push(roof);
    return mesh;
  }

  function dressGrove() {
    var cx = OX + 3.5 * CELL;
    var cz = OZ + 1.5 * CELL;
    var lawn = new T.Mesh(
      new T.CircleGeometry(11.5, 24),
      new T.MeshLambertMaterial({ color: 0x4f8a45, map: stucco(0x4f8a45) })
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(cx - 12.2, 0.05, cz);
    scene.add(lawn);
    extras.push(lawn);
    var ring = new T.Mesh(
      new T.RingGeometry(10.4, 12.2, 28),
      new T.MeshLambertMaterial({ color: 0x3a3e44, map: asphalt() })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(cx - 12.2, 0.055, cz);
    scene.add(ring);
    extras.push(ring);
    house(cx - 18.5, cz - 6.5, 6.4, 5.2, 3.2, 0xd8c7a2, 0.2);
    house(cx - 18.8, cz + 6.2, 6.2, 5.0, 3.1, 0x6f8b6c, -0.15);
    house(cx - 8.4, cz - 9.4, 5.6, 4.6, 3.0, 0xc4a574, 0.05);
    house(cx - 8.2, cz + 9.2, 5.8, 4.8, 3.15, 0x8d4b3c, -0.08);
    palm(cx - 22.4, cz - 7.4, 4.6);
    palm(cx - 22.2, cz + 7.6, 4.4);
    palm(cx - 8.8, cz - 11.2, 4.0);
    palm(cx - 8.6, cz + 11.4, 4.2);
    palm(cx - 26.2, cz + 9.4, 4.8);
  }

  function dressDowntown() {
    var i;
    var towers = [
      [OX + 5.5 * CELL, OZ + 6.35 * CELL, 28, 0x4a5568],
      [OX + 6.4 * CELL, OZ + 6.7 * CELL, 36, 0x3e4a58],
      [OX + 7.2 * CELL, OZ + 6.15 * CELL, 24, 0x5c5348],
      [OX + 5.2 * CELL, OZ + 6.55 * CELL, 22, 0x6a625c],
      [OX + 7.6 * CELL, OZ + 6.85 * CELL, 32, 0x3a4452]
    ];
    var win = windowGrid();
    for (i = 0; i < towers.length; i++) {
      var t = towers[i];
      var mesh = new T.Mesh(
        new T.BoxGeometry(7.5, t[2], 7.5),
        new T.MeshLambertMaterial({ color: t[3], map: win })
      );
      mesh.position.set(t[0], t[2] / 2, t[1]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.decorative = true;
      scene.add(mesh);
      extras.push(mesh);
      var glow = new T.MeshLambertMaterial({
        color: 0xffc978,
        emissive: 0xff9a3a,
        emissiveIntensity: 0.15
      });
      neonMats.push(glow);
      var band = new T.Mesh(new T.BoxGeometry(7.7, 0.35, 7.7), glow);
      band.position.set(t[0], t[2] - 0.4, t[1]);
      scene.add(band);
      extras.push(band);
    }
    var deck = new T.Mesh(
      new T.BoxGeometry(46, 1.1, 8),
      new T.MeshLambertMaterial({ color: 0x6e7278, map: asphalt() })
    );
    deck.position.set(OX + 6.2 * CELL, 6.4, OZ + 4.55 * CELL);
    deck.castShadow = true;
    scene.add(deck);
    extras.push(deck);
    var p;
    for (p = 0; p < 4; p++) {
      var pillar = new T.Mesh(
        new T.BoxGeometry(1.1, 6.2, 1.1),
        new T.MeshLambertMaterial({ color: 0x5a5e64 })
      );
      pillar.position.set(OX + 5.4 * CELL + p * 8, 3.1, OZ + 4.55 * CELL);
      scene.add(pillar);
      extras.push(pillar);
    }
    var alley = new T.Mesh(
      new T.PlaneGeometry(3.2, 16),
      new T.MeshLambertMaterial({ color: 0x2c3036, map: asphalt() })
    );
    alley.rotation.x = -Math.PI / 2;
    alley.position.set(OX + 6.05 * CELL, 0.06, OZ + 5.5 * CELL);
    scene.add(alley);
    extras.push(alley);
  }

  function dressPalms() {
    var spots = [
      [OX + 1.2 * CELL, OZ + 0.4 * CELL],
      [OX + 0.6 * CELL, OZ + 2.2 * CELL],
      [OX + 2.1 * CELL, OZ + 1.1 * CELL],
      [OX + 4.2 * CELL, OZ + 0.6 * CELL],
      [OX + 1.4 * CELL, OZ + 3.4 * CELL]
    ];
    var i;
    for (i = 0; i < spots.length; i++) palm(spots[i][0], spots[i][1], 3.6 + (i % 3) * 0.3);
  }

  function makeSky() {
    sky = new T.Mesh(
      new T.SphereGeometry(520, 16, 12),
      new T.MeshBasicMaterial({ color: 0xf0a060, side: T.BackSide, fog: false })
    );
    scene.add(sky);
  }

  function todColors(t) {
    if (t < 0.22) return { sky: 0x7ea0c4, fog: 0xb7c4d0, sun: 0xfff1d6, sunI: 0.85, hemi: 0.7, name: 'Morning' };
    if (t < 0.48) return { sky: 0x8eb4c9, fog: 0xc5d2da, sun: 0xfff6e0, sunI: 1.05, hemi: 0.78, name: 'Day' };
    if (t < 0.72) return { sky: 0xf0a060, fog: 0xe0a070, sun: 0xffb060, sunI: 1.15, hemi: 0.62, name: 'Golden sunset' };
    return { sky: 0x12182a, fog: 0x1a2238, sun: 0x6a7cff, sunI: 0.28, hemi: 0.32, name: 'Neon night' };
  }

  function applyTod() {
    var look = todColors(clock);
    if (scene) {
      scene.background = new T.Color(look.sky);
      if (scene.fog) {
        scene.fog.color.setHex(look.fog);
        scene.fog.near = clock > 0.72 ? 90 : 140;
        scene.fog.far = clock > 0.72 ? 420 : 640;
      }
    }
    if (sky) sky.material.color.setHex(look.sky);
    if (sun) {
      sun.color.setHex(look.sun);
      sun.intensity = look.sunI;
      var ang = clock * Math.PI * 2;
      sun.position.set(Math.cos(ang) * 80, 28 + Math.sin(ang) * 70, 24);
    }
    if (hemi) hemi.intensity = look.hemi;
    var night = clock > 0.72;
    var i;
    for (i = 0; i < neonMats.length; i++) neonMats[i].emissiveIntensity = night ? 0.95 : 0.18;
    var chip = document.getElementById('todChip');
    if (chip) chip.textContent = look.name;
  }

  function detectAuto() {
    var touch = (navigator.maxTouchPoints || 0) > 0;
    var mem = navigator.deviceMemory || 4;
    if (touch || mem <= 2) return 'low';
    if (mem <= 4) return 'medium';
    return 'high';
  }

  function applyGfx(level) {
    var pick = level === 'auto' ? detectAuto() : level;
    if (pick === applied || !renderer) return;
    applied = pick;
    var cap = pick === 'low' ? 1 : (pick === 'medium' ? 1.35 : 2);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    renderer.shadowMap.enabled = pick !== 'low';
    renderer.shadowMap.type = pick === 'high' ? T.PCFSoftShadowMap : T.BasicShadowMap;
    if (sun) {
      sun.castShadow = pick !== 'low';
      if (sun.shadow) {
        var sz = pick === 'high' ? 2048 : 1024;
        sun.shadow.mapSize.set(sz, sz);
        sun.shadow.camera.near = 4;
        sun.shadow.camera.far = 220;
        sun.shadow.camera.left = -80;
        sun.shadow.camera.right = 80;
        sun.shadow.camera.top = 80;
        sun.shadow.camera.bottom = -80;
      }
    }
    var hide = pick === 'low';
    var i;
    for (i = 0; i < extras.length; i++) {
      if (extras[i].userData && extras[i].userData.fancy) extras[i].visible = !hide;
    }
  }

  function boot(nextScene, nextRenderer, world) {
    scene = nextScene;
    renderer = nextRenderer;
    sun = findSun(scene);
    applyTextures(scene);
    dressGrove();
    dressDowntown();
    dressPalms();
    makeSky();
    applyTod();
    try { gfx = localStorage.getItem('crimeCityGfx') || 'auto'; } catch (err) { gfx = 'auto'; }
    applyGfx(gfx);
    var sel = document.getElementById('gfxPick');
    if (sel) {
      sel.value = gfx;
      sel.addEventListener('change', function () {
        gfx = sel.value;
        try { localStorage.setItem('crimeCityGfx', gfx); } catch (err) {}
        applied = '';
        applyGfx(gfx);
      });
    }
    if (world && world.bike) world.bike.userData.bmx = 1;
  }

  function step(dt) {
    clock += dt / 180;
    if (clock > 1) clock -= 1;
    applyTod();
  }

  function setClock(t) {
    clock = t;
    applyTod();
  }

  window.Drop1Look = {
    boot: boot,
    step: step,
    setClock: setClock,
    clock: function () { return clock; },
    name: function () { return todColors(clock).name; },
    gfx: function () { return gfx; }
  };
})();
