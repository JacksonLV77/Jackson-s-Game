/*
 * Drop 1 look: golden sunset, time of day, textures, shadows, palms, skyline, graphics.
 * Classic script. Expects THREE. Public API: window.Drop1Look
 */
(function () {
  'use strict';

  var T = window.THREE;
  var scene = null;
  var renderer = null;
  var cityWorld = null;
  var sun = null;
  var hemi = null;
  var sky = null;
  var sunDisc = null;
  var clock = 0.62;
  var gfx = 'auto';
  var applied = '';
  var extras = [];
  var neonMats = [];
  var towerMats = [];
  var glassCityMats = [];
  var towerNight = null;
  var solids = [];
  var OX = 18;
  var OZ = -68;
  var CELL = 34;
  var focus = { x: 122.5, z: -17 };
  var skyName = '';

  function canvasTex(draw, size) {
    var c = document.createElement('canvas');
    c.width = c.height = size || 128;
    draw(c.getContext('2d'), c.width);
    var tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  function noise(g, s, hex, count) {
    var r = (hex >> 16) & 255;
    var gv = (hex >> 8) & 255;
    var b = hex & 255;
    var i;
    g.fillStyle = 'rgb(' + r + ',' + gv + ',' + b + ')';
    g.fillRect(0, 0, s, s);
    for (i = 0; i < count; i++) {
      var n = (Math.sin(i * 12.1 + hex) * 43758.5) % 1;
      if (n < 0) n += 1;
      g.fillStyle = 'rgba(0,0,0,' + (0.04 + n * 0.08) + ')';
      g.fillRect((n * 97 + i * 13) % s, (n * 53 + i * 7) % s, 2, 2);
    }
  }

  function stucco(hex) {
    return canvasTex(function (g, s) {
      noise(g, s, hex, 420);
      g.strokeStyle = 'rgba(255,255,255,0.08)';
      g.strokeRect(2, 2, s - 4, s - 4);
    }, 128);
  }

  function siding(hex) {
    return canvasTex(function (g, s) {
      noise(g, s, hex, 180);
      var y;
      g.strokeStyle = 'rgba(0,0,0,0.18)';
      for (y = 6; y < s; y += 8) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(s, y);
        g.stroke();
      }
    }, 128);
  }

  function shingles() {
    return canvasTex(function (g, s) {
      g.fillStyle = '#6a3a2c';
      g.fillRect(0, 0, s, s);
      var y;
      var x;
      for (y = 0; y < s; y += 10) {
        for (x = (y / 10) % 2 ? 0 : 8; x < s; x += 16) {
          g.fillStyle = ((x + y) % 32 === 0) ? '#7a4634' : '#5c3226';
          g.fillRect(x, y, 14, 8);
        }
      }
    }, 128);
  }

  function asphalt() {
    return canvasTex(function (g, s) {
      g.fillStyle = '#5c6168';
      g.fillRect(0, 0, s, s);
      var i;
      for (i = 0; i < 800; i++) {
        var n = ((Math.sin(i * 19.7) * 9999) % 1 + 1) % 1;
        g.fillStyle = n > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
        g.fillRect((n * 80 + i * 11) % s, (n * 40 + i * 17) % s, 2, 1);
      }
    }, 128);
  }

  function windowGrid(night) {
    return canvasTex(function (g, s) {
      g.fillStyle = night ? '#0b1624' : '#16344a';
      g.fillRect(0, 0, s, s);
      var x;
      var y;
      for (y = 6; y < s - 6; y += 16) {
        for (x = 6; x < s - 6; x += 14) {
          g.fillStyle = night || ((x + y) % 42 === 0) ? '#ffe7a8' : '#4f8eae';
          g.fillRect(x, y, 8, 10);
          g.fillStyle = night ? 'rgba(255, 214, 140, 0.55)' : 'rgba(210, 236, 255, 0.72)';
          g.fillRect(x, y, 3, 10);
          g.strokeStyle = 'rgba(8, 18, 28, 0.7)';
          g.strokeRect(x, y, 8, 10);
        }
      }
      g.fillStyle = 'rgba(186, 224, 255, 0.28)';
      g.fillRect(0, 0, 14, s);
      g.fillStyle = 'rgba(255, 186, 110, 0.16)';
      g.fillRect(s * 0.58, 0, 8, s);
    }, 128);
  }

  function grassTex() {
    return canvasTex(function (g, s) {
      g.fillStyle = '#3f7a3a';
      g.fillRect(0, 0, s, s);
      var i;
      for (i = 0; i < 500; i++) {
        g.fillStyle = i % 2 ? '#4f8a45' : '#356832';
        g.fillRect((i * 17) % s, (i * 29) % s, 2, 3);
      }
    }, 128);
  }

  function findSun(sc) {
    var i;
    var found = null;
    for (i = 0; i < sc.children.length; i++) {
      if (sc.children[i].isDirectionalLight) found = sc.children[i];
      if (sc.children[i].isHemisphereLight) hemi = sc.children[i];
    }
    return found;
  }

  function meshHeight(obj) {
    var geo = obj.geometry;
    if (geo && geo.parameters && geo.parameters.height) return geo.parameters.height * (obj.scale.y || 1);
    return 4;
  }

  function applyTextures(sc) {
    var road = asphalt();
    var wins = windowGrid(false);
    road.repeat.set(18, 18);
    sc.traverse(function (obj) {
      if ((!obj.isMesh && !obj.isInstancedMesh) || !obj.material || !obj.material.color) return;
      if (obj.userData && obj.userData.kind === 'ground') {
        obj.receiveShadow = true;
        if (!obj.userData.dropGround) {
          var gmap = obj.material.map || road;
          obj.material = new T.MeshPhongMaterial({ color: 0xffffff, map: gmap, shininess: 8 });
          obj.userData.dropGround = 1;
        }
      }
      if (obj.userData && (obj.userData.kind === 'building' || obj.userData.kind === 'roof')) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
      if (obj.userData && obj.userData.kind === 'building' && !obj.userData.dropTex) {
        var hex = obj.material.color.getHex();
        var tall = meshHeight(obj) > 10 || !!(obj.userData && obj.userData.glass);
        if (tall) {
          var glass = windowGrid(clock > 0.72);
          glass.repeat.set(2, Math.max(2, Math.round(meshHeight(obj) / 6)));
          obj.material = new T.MeshPhongMaterial({
            color: 0x3a6a88,
            map: glass,
            shininess: 240,
            specular: 0xffffff,
            emissive: 0x1a3a50,
            emissiveIntensity: clock > 0.72 ? 0.55 : 0.22
          });
          glassCityMats.push(obj.material);
        } else {
          obj.material = obj.material.clone();
          obj.material.map = siding(hex);
          obj.material.needsUpdate = true;
        }
        obj.userData.dropTex = 1;
      }
      if (obj.userData && obj.userData.kind === 'roof' && !obj.userData.dropTex) {
        obj.material = obj.material.clone();
        obj.material.map = shingles();
        obj.material.needsUpdate = true;
        obj.userData.dropTex = 1;
      }
    });
  }

  function add(mesh, fancy) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (fancy) mesh.userData.fancy = true;
    scene.add(mesh);
    extras.push(mesh);
    return mesh;
  }

  function palm(x, z, h) {
    var g = new T.Group();
    var trunk = new T.Mesh(
      new T.CylinderGeometry(0.12, 0.24, h, 8),
      new T.MeshLambertMaterial({ color: 0x6b4a32, map: stucco(0x6b4a32) })
    );
    trunk.position.y = h / 2;
    trunk.castShadow = true;
    g.add(trunk);
    var crown = new T.Mesh(
      new T.SphereGeometry(0.28, 8, 6),
      new T.MeshLambertMaterial({ color: 0x3d6b32 })
    );
    crown.position.y = h;
    g.add(crown);
    var i;
    for (i = 0; i < 8; i++) {
      var frond = new T.Mesh(
        new T.BoxGeometry(0.16, 0.05, 2.05),
        new T.MeshLambertMaterial({ color: i % 2 ? 0x2f8a45 : 0x3d9a4c })
      );
      frond.position.set(0, h - 0.05, 0.85);
      frond.rotation.y = (i / 8) * Math.PI * 2;
      frond.rotation.x = 0.55;
      frond.castShadow = true;
      g.add(frond);
    }
    g.position.set(x, 0.02, z);
    g.userData.decorative = true;
    scene.add(g);
    extras.push(g);
  }

  function windowPane(parent, x, y, z, yaw) {
    var pane = new T.Mesh(
      new T.BoxGeometry(0.9, 0.85, 0.08),
      new T.MeshLambertMaterial({ color: 0xffe2b0, emissive: 0xffb85a, emissiveIntensity: 0.22 })
    );
    pane.position.set(x, y, z);
    pane.rotation.y = yaw || 0;
    parent.add(pane);
    neonMats.push(pane.material);
  }

  function bungalow(x, z, w, d, h, wall, yaw) {
    var g = new T.Group();
    var body = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      new T.MeshLambertMaterial({ color: wall, map: siding(wall) })
    );
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    var roofMat = new T.MeshLambertMaterial({ color: 0x6e4032, map: shingles() });
    var left = new T.Mesh(new T.BoxGeometry(w + 0.7, 0.16, d * 0.72), roofMat);
    left.position.set(0, h + 0.85, -d * 0.22);
    left.rotation.x = 0.72;
    left.castShadow = true;
    g.add(left);
    var right = left.clone();
    right.position.z = d * 0.22;
    right.rotation.x = -0.48;
    g.add(right);
    var porch = new T.Mesh(
      new T.BoxGeometry(w * 0.55, 0.12, 1.5),
      new T.MeshLambertMaterial({ color: 0xc4b49a, map: stucco(0xc4b49a) })
    );
    porch.position.set(0, 0.18, d / 2 + 0.7);
    g.add(porch);
    var postL = new T.Mesh(new T.BoxGeometry(0.12, 1.7, 0.12), new T.MeshLambertMaterial({ color: 0xf4f1ea }));
    postL.position.set(-w * 0.2, 1.0, d / 2 + 1.25);
    g.add(postL);
    var postR = postL.clone();
    postR.position.x = w * 0.2;
    g.add(postR);
    var door = new T.Mesh(
      new T.BoxGeometry(0.85, 1.7, 0.08),
      new T.MeshLambertMaterial({ color: 0x5a3828 })
    );
    door.position.set(0, 0.95, d / 2 + 0.05);
    g.add(door);
    windowPane(g, -w * 0.28, 1.7, d / 2 + 0.05, 0);
    windowPane(g, w * 0.28, 1.7, d / 2 + 0.05, 0);
    windowPane(g, w / 2 + 0.05, 1.7, 0, Math.PI / 2);
    windowPane(g, -w / 2 - 0.05, 1.7, 0, Math.PI / 2);
    var bush = new T.Mesh(
      new T.SphereGeometry(0.42, 8, 6),
      new T.MeshLambertMaterial({ color: 0x2f7a3a })
    );
    bush.position.set(-w * 0.38, 0.42, d / 2 + 1.15);
    g.add(bush);
    var bushR = bush.clone();
    bushR.position.x = w * 0.38;
    g.add(bushR);
    var chim = new T.Mesh(
      new T.BoxGeometry(0.45, 1.1, 0.45),
      new T.MeshLambertMaterial({ color: 0x8d4b3c, map: stucco(0x8d4b3c) })
    );
    chim.position.set(w * 0.28, h + 1.05, -d * 0.1);
    chim.castShadow = true;
    g.add(chim);
    g.position.set(x, 0, z);
    g.rotation.y = yaw || 0;
    g.userData.decorative = true;
    scene.add(g);
    extras.push(g);
    solids.push({ minX: x - w / 2 + 0.15, maxX: x + w / 2 - 0.15, minY: 0, maxY: h + 0.6, minZ: z - d / 2 + 0.15, maxZ: z + d / 2 - 0.15 });
    addCollider(x, z, w, d, h + 0.6);
    return g;
  }

  function lamp(x, z) {
    var pole = new T.Mesh(
      new T.CylinderGeometry(0.07, 0.09, 3.4, 6),
      new T.MeshLambertMaterial({ color: 0x2c3138 })
    );
    pole.position.set(x, 1.7, z);
    pole.castShadow = true;
    add(pole, true);
    var head = new T.Mesh(
      new T.SphereGeometry(0.18, 8, 6),
      new T.MeshLambertMaterial({ color: 0xffe0a0, emissive: 0xffc978, emissiveIntensity: 0.35 })
    );
    head.position.set(x, 3.45, z);
    add(head, true);
    neonMats.push(head.material);
  }

  function fence(x, z, w, yaw) {
    var rail = new T.Mesh(
      new T.BoxGeometry(w, 0.08, 0.08),
      new T.MeshLambertMaterial({ color: 0xf4f1ea })
    );
    rail.position.set(x, 0.85, z);
    rail.rotation.y = yaw || 0;
    add(rail, true);
    var i;
    for (i = 0; i < 5; i++) {
      var post = new T.Mesh(
        new T.BoxGeometry(0.08, 0.95, 0.08),
        new T.MeshLambertMaterial({ color: 0xf4f1ea })
      );
      var ox = Math.cos(yaw || 0) * ((i - 2) * (w / 4));
      var oz = -Math.sin(yaw || 0) * ((i - 2) * (w / 4));
      post.position.set(x + ox, 0.48, z + oz);
      add(post, true);
    }
  }

  function dressGrove() {
    var cx = OX + 3.5 * CELL;
    var cz = OZ + 1.5 * CELL;
    var lawn = new T.Mesh(
      new T.CircleGeometry(11.5, 28),
      new T.MeshLambertMaterial({ color: 0x4f8a45, map: grassTex() })
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(cx - 12.2, 0.05, cz);
    lawn.receiveShadow = true;
    scene.add(lawn);
    extras.push(lawn);
    var ring = new T.Mesh(
      new T.RingGeometry(10.4, 12.4, 32),
      new T.MeshLambertMaterial({ color: 0x3a3e44, map: asphalt() })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(cx - 12.2, 0.055, cz);
    ring.receiveShadow = true;
    scene.add(ring);
    extras.push(ring);
    var curb = new T.Mesh(
      new T.RingGeometry(12.35, 12.7, 32),
      new T.MeshLambertMaterial({ color: 0xc8c2a8 })
    );
    curb.rotation.x = -Math.PI / 2;
    curb.position.set(cx - 12.2, 0.07, cz);
    scene.add(curb);
    extras.push(curb);
    bungalow(cx - 12.4, cz - 16.8, 6.4, 5.2, 3.05, 0xd8c7a2, 0.05);
    bungalow(cx - 12.2, cz + 16.6, 6.2, 5.0, 3.0, 0x6f8b6c, -0.04);
    bungalow(cx - 26.8, cz - 8.4, 5.6, 4.8, 2.95, 0xc4a574, 1.52);
    bungalow(cx - 26.6, cz + 8.2, 5.8, 4.8, 3.05, 0x8d4b3c, 1.48);
    bungalow(cx + 2.4, cz - 15.4, 5.4, 4.6, 2.9, 0xb7a07a, -0.2);
    palm(cx - 8.6, cz - 13.4, 5.0);
    palm(cx - 8.4, cz + 13.6, 4.8);
    palm(cx - 20.8, cz - 12.8, 4.6);
    palm(cx - 20.6, cz + 13.0, 4.7);
    palm(cx - 24.8, cz - 1.4, 5.2);
    palm(cx - 4.2, cz - 11.8, 4.4);
    palm(cx - 4.0, cz + 12.0, 4.5);
    lamp(cx - 12.2, cz - 13.2);
    lamp(cx - 12.2, cz + 13.2);
    fence(cx - 6.8, cz - 4.6, 4.4, 1.57);
    fence(cx - 6.8, cz + 4.4, 4.4, 1.57);
    var mail = new T.Mesh(
      new T.BoxGeometry(0.28, 0.22, 0.42),
      new T.MeshLambertMaterial({ color: 0x1d4e89 })
    );
    mail.position.set(cx - 15.6, 1.05, cz + 1.6);
    add(mail, true);
    var post = new T.Mesh(
      new T.BoxGeometry(0.08, 1.0, 0.08),
      new T.MeshLambertMaterial({ color: 0x5a4636 })
    );
    post.position.set(cx - 15.6, 0.5, cz + 1.6);
    add(post, true);
  }

  function tower(x, z, w, d, h, color) {
    var win = windowGrid(clock > 0.72);
    win.repeat.set(Math.max(1, Math.round(w / 4)), Math.max(2, Math.round(h / 6)));
    var glassMat = new T.MeshPhongMaterial({ color: 0x3a6a88, map: win, shininess: 240, specular: 0xffffff, emissive: 0x1a3a50, emissiveIntensity: clock > 0.72 ? 0.62 : 0.24, transparent: true, opacity: 0.96 });
    towerMats.push(glassMat);
    var base = new T.Mesh(
      new T.BoxGeometry(w, h * 0.62, d),
      glassMat
    );
    base.position.set(x, h * 0.31, z);
    base.userData.decorative = true;
    add(base, false);
    var mid = new T.Mesh(
      new T.BoxGeometry(w * 0.78, h * 0.26, d * 0.78),
      glassMat
    );
    mid.position.set(x, h * 0.62 + h * 0.13, z);
    add(mid, false);
    var top = new T.Mesh(
      new T.BoxGeometry(w * 0.52, h * 0.12, d * 0.52),
      glassMat
    );
    top.position.set(x, h * 0.88 + h * 0.06, z);
    add(top, true);
    var glow = new T.MeshLambertMaterial({
      color: 0xffc978,
      emissive: 0xff9a3a,
      emissiveIntensity: 0.2
    });
    neonMats.push(glow);
    var band = new T.Mesh(new T.BoxGeometry(w * 0.56, 0.28, d * 0.56), glow);
    band.position.set(x, h + 0.1, z);
    add(band, true);
    var tank = new T.Mesh(
      new T.CylinderGeometry(0.7, 0.7, 1.1, 8),
      new T.MeshLambertMaterial({ color: 0x8a9098 })
    );
    tank.position.set(x + w * 0.12, h + 0.7, z);
    add(tank, true);
    var ant = new T.Mesh(
      new T.CylinderGeometry(0.04, 0.04, 3.2, 5),
      new T.MeshLambertMaterial({ color: 0xd7deea })
    );
    ant.position.set(x - w * 0.1, h + 1.7, z);
    add(ant, true);
    solids.push({ minX: x - w / 2, maxX: x + w / 2, minY: 0, maxY: h, minZ: z - d / 2, maxZ: z + d / 2 });
    addCollider(x, z, w, d, h);
  }

  function addCollider(x, z, w, d, h) {
    var hit = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      new T.MeshBasicMaterial({ visible: false })
    );
    hit.position.set(x, h / 2, z);
    hit.visible = false;
    hit.userData.kind = 'building';
    scene.add(hit);
    if (cityWorld && cityWorld.buildings) cityWorld.buildings.push(hit);
  }

  function dressDowntown() {
    var i;
    var towers = [
      [OX + 4.5 * CELL, OZ + 5.5 * CELL - 6.4, 8.2, 6.2, 54, 0x2a4258],
      [OX + 5.5 * CELL - 5.6, OZ + 5.5 * CELL - 6.6, 6.4, 5.6, 68, 0x24384c],
      [OX + 5.5 * CELL + 5.6, OZ + 5.5 * CELL - 6.6, 6.4, 5.6, 46, 0x31485c],
      [OX + 6.5 * CELL - 5.8, OZ + 5.5 * CELL - 6.6, 6.6, 5.6, 78, 0x2c4054],
      [OX + 6.5 * CELL + 5.8, OZ + 5.5 * CELL - 6.6, 6.6, 5.6, 58, 0x31485c],
      [OX + 7.5 * CELL - 5.4, OZ + 5.5 * CELL + 6.6, 6.6, 5.6, 60, 0x223648],
      [OX + 7.5 * CELL + 5.4, OZ + 5.5 * CELL + 6.6, 6.4, 5.6, 48, 0x2a4054],
      [OX + 8.5 * CELL, OZ + 5.5 * CELL - 6.2, 8.0, 6.2, 64, 0x314456],
      [OX + 4.5 * CELL, OZ + 6.5 * CELL + 6.4, 8.0, 6.2, 52, 0x1c3044],
      [OX + 5.5 * CELL - 5.6, OZ + 6.5 * CELL - 6.6, 6.6, 5.6, 86, 0x182838],
      [OX + 5.5 * CELL + 5.6, OZ + 6.5 * CELL - 6.6, 6.6, 5.6, 62, 0x1e3246],
      [OX + 6.5 * CELL - 5.8, OZ + 6.5 * CELL + 6.6, 6.6, 5.6, 72, 0x203448],
      [OX + 6.5 * CELL + 5.8, OZ + 6.5 * CELL + 6.6, 6.6, 5.6, 94, 0x1e3246],
      [OX + 7.5 * CELL, OZ + 6.5 * CELL + 6.4, 8.2, 6.2, 70, 0x152838],
      [OX + 8.5 * CELL, OZ + 6.5 * CELL + 6.2, 7.8, 6.2, 58, 0x24384c],
      [OX + 5.4 * CELL, OZ + 7.55 * CELL, 6.6, 5.6, 90, 0x2a4860],
      [OX + 6.5 * CELL, OZ + 7.7 * CELL, 7.4, 6.0, 108, 0x234058],
      [OX + 7.6 * CELL, OZ + 7.55 * CELL, 6.8, 5.6, 98, 0x2c4a62]
    ];
    for (i = 0; i < towers.length; i++) {
      var t = towers[i];
      tower(t[0], t[1], t[2], t[3], t[4], t[5]);
    }
    var deck = new T.Mesh(
      new T.BoxGeometry(9.4, 1.15, 18),
      new T.MeshLambertMaterial({ color: 0x6e7278, map: asphalt() })
    );
    deck.position.set(OX + 6.5 * CELL, 6.8, OZ + 5.5 * CELL);
    add(deck, false);
    solids.push({
      minX: deck.position.x - 4.7,
      maxX: deck.position.x + 4.7,
      minY: 6.15,
      maxY: 7.45,
      minZ: deck.position.z - 9,
      maxZ: deck.position.z + 9
    });
    var railL = new T.Mesh(
      new T.BoxGeometry(0.18, 0.7, 18),
      new T.MeshLambertMaterial({ color: 0xd7deea })
    );
    railL.position.set(OX + 6.5 * CELL - 4.5, 7.55, OZ + 5.5 * CELL);
    add(railL, true);
    var railR = railL.clone();
    railR.position.x = OX + 6.5 * CELL + 4.5;
    add(railR, true);
    var p;
    for (p = 0; p < 5; p++) {
      var pillar = new T.Mesh(
        new T.BoxGeometry(1.2, 6.6, 1.2),
        new T.MeshLambertMaterial({ color: 0x5a5e64, map: stucco(0x5a5e64) })
      );
      pillar.position.set(OX + 6.5 * CELL, 3.3, OZ + 5.5 * CELL - 7.2 + p * 3.6);
      add(pillar, false);
      solids.push({
        minX: pillar.position.x - 0.7,
        maxX: pillar.position.x + 0.7,
        minY: 0,
        maxY: 6.6,
        minZ: pillar.position.z - 0.7,
        maxZ: pillar.position.z + 0.7
      });
    }
    var alley = new T.Mesh(
      new T.PlaneGeometry(3.4, 18),
      new T.MeshLambertMaterial({ color: 0x2c3036, map: asphalt() })
    );
    alley.rotation.x = -Math.PI / 2;
    alley.position.set(OX + 6.05 * CELL, 0.06, OZ + 5.5 * CELL);
    alley.receiveShadow = true;
    scene.add(alley);
    extras.push(alley);
    var dump = new T.Mesh(
      new T.BoxGeometry(1.6, 1.15, 1.1),
      new T.MeshLambertMaterial({ color: 0x2f6f4a })
    );
    dump.position.set(OX + 6.05 * CELL, 0.6, OZ + 5.35 * CELL);
    add(dump, true);
    var fire = new T.Mesh(
      new T.BoxGeometry(0.12, 8.5, 1.4),
      new T.MeshLambertMaterial({ color: 0x3a3e44 })
    );
    fire.position.set(OX + 5.55 * CELL + 4.4, 4.4, OZ + 6.35 * CELL);
    add(fire, true);
    lamp(OX + 6.0 * CELL, OZ + 6.0 * CELL - 8);
    lamp(OX + 6.6 * CELL, OZ + 6.0 * CELL + 8);
    var shopColors = [0x1d4e89, 0xc0392b, 0x1f7a4c, 0xb8860b];
    var s;
    for (s = 0; s < 4; s++) {
      var awning = new T.Mesh(
        new T.BoxGeometry(5.6, 0.14, 1.7),
        new T.MeshLambertMaterial({ color: shopColors[s] })
      );
      awning.position.set(OX + 5.35 * CELL + s * 8.4, 3.35, OZ + 6.0 * CELL - 7.4);
      add(awning, true);
      var sign = new T.Mesh(
        new T.BoxGeometry(2.4, 0.7, 0.12),
        new T.MeshLambertMaterial({ color: 0xf4f1ea, emissive: 0xf3d36b, emissiveIntensity: 0.18 })
      );
      sign.position.set(OX + 5.35 * CELL + s * 8.4, 4.15, OZ + 6.0 * CELL - 6.5);
      add(sign, true);
      neonMats.push(sign.material);
    }
    palm(OX + 5.2 * CELL, OZ + 6.0 * CELL - 9.5, 5.4);
    palm(OX + 7.1 * CELL, OZ + 6.0 * CELL - 9.2, 5.1);
    palm(OX + 6.2 * CELL, OZ + 6.0 * CELL + 10.4, 5.6);
    var neonColors = [0xff3ad2, 0x3ad2ff, 0xffe14a, 0x7dff6a];
    var n;
    for (n = 0; n < 4; n++) {
      var neon = new T.Mesh(
        new T.BoxGeometry(2.8, 0.42, 0.12),
        new T.MeshLambertMaterial({ color: neonColors[n], emissive: neonColors[n], emissiveIntensity: 0.35 })
      );
      neon.position.set(OX + 5.4 * CELL + n * 7.6, 5.4, OZ + 6.0 * CELL - 6.2);
      add(neon, true);
      neonMats.push(neon.material);
    }
  }

  function dressPalms() {
    var spots = [
      [OX + 1.2 * CELL, OZ + 0.4 * CELL],
      [OX + 0.6 * CELL, OZ + 2.2 * CELL],
      [OX + 2.1 * CELL, OZ + 1.1 * CELL],
      [OX + 4.2 * CELL, OZ + 0.6 * CELL],
      [OX + 1.4 * CELL, OZ + 3.4 * CELL],
      [OX + 3.8 * CELL, OZ + 2.4 * CELL],
      [OX + 2.6 * CELL, OZ + 0.3 * CELL]
    ];
    var i;
    for (i = 0; i < spots.length; i++) palm(spots[i][0], spots[i][1], 3.8 + (i % 3) * 0.35);
  }

  function dressShops() {
    var spots = [
      [OX + 5.5 * CELL, OZ + 5.5 * CELL, 0xc0392b],
      [OX + 3.5 * CELL, OZ + 4.5 * CELL, 0xf3d36b],
      [OX + 4.5 * CELL, OZ + 2.5 * CELL, 0xf4efe6]
    ];
    var i;
    for (i = 0; i < spots.length; i++) {
      var awn = new T.Mesh(
        new T.BoxGeometry(5.2, 0.1, 1.4),
        new T.MeshLambertMaterial({ color: spots[i][2] })
      );
      awn.position.set(spots[i][0], 3.15, spots[i][1] - 4.4);
      add(awn, true);
    }
  }

  function skyTexture(look) {
    var c = document.createElement('canvas');
    c.width = 16;
    c.height = 256;
    var g = c.getContext('2d');
    var top = look.sky;
    var bot = look.fog;
    var tr = (top >> 16) & 255;
    var tg = (top >> 8) & 255;
    var tb = top & 255;
    var br = (bot >> 16) & 255;
    var bg = (bot >> 8) & 255;
    var bb = bot & 255;
    var y;
    for (y = 0; y < 256; y++) {
      var t = y / 255;
      var r = Math.round(tr + (br - tr) * t);
      var gv = Math.round(tg + (bg - tg) * t);
      var b = Math.round(tb + (bb - tb) * t);
      g.fillStyle = 'rgb(' + r + ',' + gv + ',' + b + ')';
      g.fillRect(0, y, 16, 1);
    }
    var tex = new T.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function makeSky() {
    sky = new T.Mesh(
      new T.SphereGeometry(520, 20, 14),
      new T.MeshBasicMaterial({ color: 0xf0a060, side: T.BackSide, fog: false })
    );
    scene.add(sky);
    sunDisc = new T.Mesh(
      new T.SphereGeometry(14, 12, 10),
      new T.MeshBasicMaterial({ color: 0xffd27a, fog: false })
    );
    scene.add(sunDisc);
  }

  function todColors(t) {
    if (t < 0.22) return { sky: 0x7ea0c4, fog: 0xb7c4d0, sun: 0xfff1d6, sunI: 0.85, hemi: 0.7, name: 'Morning' };
    if (t < 0.48) return { sky: 0x8eb4c9, fog: 0xc5d2da, sun: 0xfff6e0, sunI: 1.05, hemi: 0.78, name: 'Day' };
    if (t < 0.72) return { sky: 0xff5a10, fog: 0xff8a38, sun: 0xff6a18, sunI: 1.92, hemi: 0.58, name: 'Golden sunset' };
    return { sky: 0x02040c, fog: 0x070b16, sun: 0x6a78c8, sunI: 0.08, hemi: 0.12, name: 'Neon night' };
  }

  function applyTod() {
    var look = todColors(clock);
    if (scene) {
      scene.background = new T.Color(look.sky);
      if (scene.fog) {
        scene.fog.color.setHex(look.fog);
        scene.fog.near = clock > 0.72 ? 70 : (clock > 0.48 ? 240 : 160);
        scene.fog.far = clock > 0.72 ? 380 : (clock > 0.48 ? 820 : 760);
      }
    }
    if (sky && skyName !== look.name) {
      if (sky.material.map) sky.material.map.dispose();
      sky.material.map = skyTexture(look);
      sky.material.color.setHex(0xffffff);
      sky.material.needsUpdate = true;
      skyName = look.name;
    }
    var ang = clock * Math.PI * 2;
    if (sun) {
      sun.color.setHex(look.sun);
      sun.intensity = look.sunI;
      var elev = (clock > 0.48 && clock < 0.72) ? 14 : (12 + Math.max(0, Math.sin(ang)) * 34);
      sun.position.set(focus.x + Math.cos(ang) * 52, elev, focus.z + 22);
      if (sun.target) {
        sun.target.position.set(focus.x, 0, focus.z);
        sun.target.updateMatrixWorld();
      }
    }
    if (sunDisc) {
      sunDisc.position.set(focus.x + Math.cos(ang) * 220, 20 + Math.sin(ang) * 90, focus.z + 40);
      sunDisc.visible = clock < 0.78;
    }
    if (hemi) hemi.intensity = look.hemi;
    var night = clock > 0.72;
    if (renderer) renderer.toneMappingExposure = night ? 0.62 : 1;
    var i;
    for (i = 0; i < neonMats.length; i++) neonMats[i].emissiveIntensity = night ? 3.4 : 0.22;
    if (towerNight !== night) {
      towerNight = night;
      for (i = 0; i < towerMats.length; i++) {
        var nightWin = windowGrid(night);
        if (towerMats[i].map && towerMats[i].map.repeat) nightWin.repeat.copy(towerMats[i].map.repeat);
        if (towerMats[i].map) towerMats[i].map.dispose();
        towerMats[i].map = nightWin;
        towerMats[i].emissiveIntensity = night ? 0.85 : 0.24;
        towerMats[i].needsUpdate = true;
      }
      for (i = 0; i < glassCityMats.length; i++) {
        var cityWin = windowGrid(night);
        if (glassCityMats[i].map && glassCityMats[i].map.repeat) cityWin.repeat.copy(glassCityMats[i].map.repeat);
        if (glassCityMats[i].map) glassCityMats[i].map.dispose();
        glassCityMats[i].map = cityWin;
        glassCityMats[i].emissiveIntensity = night ? 0.55 : 0.22;
        glassCityMats[i].needsUpdate = true;
      }
    }
    var chip = document.getElementById('todChip');
    if (chip) chip.textContent = look.name;
  }

  function detectAuto() {
    var mem = navigator.deviceMemory || 4;
    var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    var small = Math.min(window.innerWidth, window.innerHeight) < 520;
    if (mem <= 2) return 'low';
    if (coarse && small) return 'medium';
    if (mem <= 4 && coarse) return 'medium';
    return 'high';
  }

  function applyGfx(level) {
    var pick = level === 'auto' ? detectAuto() : level;
    if (!renderer) return;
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
        sun.shadow.bias = -0.0008;
        sun.shadow.camera.near = 2;
        sun.shadow.camera.far = 160;
        sun.shadow.camera.left = -48;
        sun.shadow.camera.right = 48;
        sun.shadow.camera.top = 48;
        sun.shadow.camera.bottom = -48;
        sun.shadow.camera.updateProjectionMatrix();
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
    cityWorld = world || null;
    sun = findSun(scene);
    if (sun && !sun.target.parent) scene.add(sun.target);
    applyTextures(scene);
    dressGrove();
    dressDowntown();
    dressPalms();
    dressShops();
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

  function step(dt, pos) {
    clock += dt / 180;
    if (clock > 1) clock -= 1;
    if (pos) {
      focus.x = pos.x;
      focus.z = pos.z;
    }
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
    solids: function () { return solids; },
    gfx: function () { return gfx; },
    applied: function () { return applied; },
    debug: function () {
      return {
        applied: applied,
        shadows: !!(renderer && renderer.shadowMap.enabled),
        sunCast: !!(sun && sun.castShadow),
        sun: sun ? { x: sun.position.x, y: sun.position.y, z: sun.position.z } : null,
        target: sun && sun.target ? { x: sun.target.position.x, z: sun.target.position.z } : null
      };
    }
  };
})();
