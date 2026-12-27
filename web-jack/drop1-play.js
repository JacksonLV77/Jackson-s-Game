/*
 * Drop 1 play: wall tags, homies, turf wars, BMX hop, nitro, map tints.
 * Classic script. Public API: window.Drop1Play
 */
(function () {
  'use strict';

  var T = window.THREE;
  var scene = null;
  var world = null;
  var tags = [];
  var homies = [];
  var warFoes = [];
  var hop = 0;
  var nitro = 0;
  var sprayCd = 0;
  var war = null;
  var OX = 18;
  var OZ = -68;
  var CELL = 34;
  var owned = {};
  var turf = {
    grove: 0.72,
    downtown: 0.28,
    strip: 0.4,
    beach: 0.5
  };

  function keyOf(ix, iz) { return ix + ',' + iz; }

  function blockAt(x, z) {
    var ix = Math.floor((x - OX) / CELL);
    var iz = Math.floor((z - OZ) / CELL);
    if (ix < 0 || iz < 0 || ix > 8 || iz > 8) return null;
    return { ix: ix, iz: iz, key: keyOf(ix, iz) };
  }

  function districtOf(ix, iz) {
    if (iz >= 7) return 'hills';
    if (ix <= 1) return 'beach';
    if (ix >= 6 && iz <= 2) return 'harbor';
    if (ix >= 6 && iz <= 4) return 'industrial';
    if (ix >= 4 && iz >= 5) return 'downtown';
    if (iz >= 3 && iz <= 4 && ix >= 2 && ix <= 5) return 'strip';
    if (ix >= 2 && ix <= 4 && iz <= 2) return 'grove';
    return 'neighborhood';
  }

  function isGrove(ix, iz) {
    return districtOf(ix, iz) === 'grove';
  }

  function load() {
    try {
      var raw = localStorage.getItem('crimeCityDrop1');
      if (!raw) return;
      var data = JSON.parse(raw);
      if (data && data.turf) turf = data.turf;
      if (data && data.owned) owned = data.owned;
      if (data && data.tags) {
        var i;
        for (i = 0; i < tags.length; i++) {
          if (data.tags[tags[i].id]) {
            tags[i].grove = true;
            tags[i].color = '#3ddc6a';
          }
        }
      }
      if (data && data.homies) {
        var h;
        for (h = 0; h < homies.length; h++) homies[h].following = !!data.homies[h];
      }
    } catch (err) {}
  }

  function save() {
    try {
      var sprayed = {};
      var i;
      for (i = 0; i < tags.length; i++) if (tags[i].grove) sprayed[tags[i].id] = 1;
      var pals = [];
      for (i = 0; i < homies.length; i++) pals.push(!!homies[i].following);
      localStorage.setItem('crimeCityDrop1', JSON.stringify({
        turf: turf,
        owned: owned,
        tags: sprayed,
        homies: pals
      }));
    } catch (err) {}
  }

  function tagMesh(x, z, yaw, color) {
    var c = document.createElement('canvas');
    c.width = 160;
    c.height = 80;
    var g = c.getContext('2d');
    g.fillStyle = 'rgba(12,16,20,0.15)';
    g.fillRect(0, 0, 160, 80);
    g.fillStyle = color;
    g.font = '900 32px sans-serif';
    g.fillText(color === '#3ddc6a' ? 'GROVE' : 'VIOLET', 10, 50);
    var tex = new T.CanvasTexture(c);
    var mat = new T.MeshBasicMaterial({ map: tex, transparent: true, side: T.FrontSide });
    var group = new T.Group();
    var front = new T.Mesh(new T.PlaneGeometry(2.1, 1.05), mat);
    var back = new T.Mesh(new T.PlaneGeometry(2.1, 1.05), mat);
    back.rotation.y = Math.PI;
    back.position.z = -0.02;
    group.add(front);
    group.add(back);
    group.position.set(x, 1.55, z);
    group.rotation.y = yaw || 0;
    scene.add(group);
    return group;
  }

  function addTag(id, x, z, yaw, color) {
    tags.push({
      id: id,
      x: x,
      z: z,
      yaw: yaw,
      color: color,
      mesh: tagMesh(x, z, yaw, color),
      grove: color === '#3ddc6a'
    });
  }

  function followBeside(index, count, px, pz, yaw) {
    var cam = window.CrimeCity && window.CrimeCity.cam ? window.CrimeCity.cam() : null;
    var fx = Math.sin(yaw || 0);
    var fz = Math.cos(yaw || 0);
    var vx;
    var vz;
    var vlen;
    var side = (index - (count - 1) / 2) * 5.4;
    if (Math.abs(side) < 5.0) side = side < 0 ? -5.0 : 5.0;
    if (cam) {
      vx = px - cam.x;
      vz = pz - cam.z;
      vlen = Math.sqrt(vx * vx + vz * vz);
      if (vlen > 1.4) {
        fx = vx / vlen;
        fz = vz / vlen;
      }
    }
    return { x: px + (-fz) * side - fx * 1.85, z: pz + fx * side - fz * 1.85 };
  }

  function blocksCameraLine(gx, gz, px, pz, cam) {
    var abx = px - cam.x;
    var abz = pz - cam.z;
    var ab2 = abx * abx + abz * abz || 1;
    var t = ((gx - cam.x) * abx + (gz - cam.z) * abz) / ab2;
    var dx;
    var dz;
    var camDx = gx - cam.x;
    var camDz = gz - cam.z;
    if (camDx * camDx + camDz * camDz < 2.05 * 2.05) return true;
    if (t < 0.02 || t > 1.08) return false;
    dx = gx - (cam.x + abx * t);
    dz = gz - (cam.z + abz * t);
    return dx * dx + dz * dz < 3.15 * 3.15;
  }

  function seedTags() {
    var spots = [
      ['g1', OX + 3.15 * CELL, OZ + 1.05 * CELL, 0, '#3ddc6a'],
      ['g2', OX + 2.55 * CELL, OZ + 1.55 * CELL, 1.57, '#3ddc6a'],
      ['p1', OX + 4.55 * CELL, OZ + 2.15 * CELL, 0, '#c45cff'],
      ['p2', OX + 5.15 * CELL, OZ + 3.45 * CELL, 1.57, '#c45cff'],
      ['p3', OX + 6.2 * CELL, OZ + 5.15 * CELL, 0, '#c45cff'],
      ['p4', OX + 5.55 * CELL, OZ + 6.15 * CELL, -1.57, '#c45cff'],
      ['p5', OX + 6.85 * CELL, OZ + 6.45 * CELL, 0, '#c45cff'],
      ['p6', OX + 4.15 * CELL, OZ + 4.55 * CELL, 1.57, '#c45cff'],
      ['p7', OX + 3.45 * CELL, OZ + 5.85 * CELL, 0, '#c45cff'],
      ['p8', OX + 7.15 * CELL, OZ + 5.35 * CELL, -1.57, '#c45cff'],
      ['p9', OX + 2.15 * CELL, OZ + 3.25 * CELL, 0, '#c45cff'],
      ['p10', OX + 5.85 * CELL, OZ + 4.15 * CELL, 1.57, '#c45cff']
    ];
    var i;
    for (i = 0; i < spots.length; i++) {
      addTag(spots[i][0], spots[i][1], spots[i][2], spots[i][3], spots[i][4]);
    }
  }

  function dressPerson(shirt, pants) {
    var g = window.GameCharacters && window.GameCharacters.buildJJ ? window.GameCharacters.buildJJ() : null;
    if (!g) return null;
    g.scale.setScalar(1.48);
    g.traverse(function (obj) {
      if (!obj.isMesh || !obj.material || !obj.material.color) return;
      var hex = obj.material.color.getHex();
      if (hex === 0xf4f1ea) {
        obj.material = obj.material.clone();
        obj.material.color.setHex(shirt);
      } else if (hex === 0x1a3c86) {
        obj.material = obj.material.clone();
        obj.material.color.setHex(pants);
      }
      obj.castShadow = true;
      obj.userData.decorative = true;
    });
    return g;
  }

  function makeHomie(x, z, look) {
    var g = dressPerson(look.shirt, look.pants);
    var armL;
    var armR;
    var legL;
    var legR;
    if (g) {
      armL = g.getObjectByName('armL');
      armR = g.getObjectByName('armR');
      legL = g.getObjectByName('legL');
      legR = g.getObjectByName('legR');
      if (look.hat === 'cap' || look.hat === 'bandana') {
        var hat = new T.Mesh(
          new T.BoxGeometry(0.3, 0.08, 0.3),
          new T.MeshLambertMaterial({ color: look.hat === 'bandana' ? 0x1f8a4c : 0x1a1a1a })
        );
        hat.position.set(0, 1.28, 0);
        hat.userData.decorative = true;
        g.add(hat);
      }
    } else {
      g = new T.Group();
      var skin = 0x5a3828;
      function part(w, h, d, color, px, py, pz) {
        var mesh = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshLambertMaterial({ color: color }));
        mesh.position.set(px, py, pz);
        mesh.castShadow = true;
        g.add(mesh);
        return mesh;
      }
      function limb(name, w, h, d, color, px, py) {
        var pivot = new T.Group();
        pivot.name = name;
        pivot.position.set(px, py, 0);
        var mesh = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshLambertMaterial({ color: color }));
        mesh.position.y = -h / 2;
        mesh.castShadow = true;
        pivot.add(mesh);
        g.add(pivot);
        return pivot;
      }
      part(0.5, 0.55, 0.28, look.shirt, 0, 1.28, 0);
      part(0.28, 0.26, 0.26, skin, 0, 1.72, 0);
      part(0.42, 0.2, 0.24, look.pants, 0, 0.96, 0);
      legL = limb('legL', 0.16, 0.5, 0.16, look.pants, -0.12, 0.86);
      legR = limb('legR', 0.16, 0.5, 0.16, look.pants, 0.12, 0.86);
      armL = limb('armL', 0.13, 0.46, 0.13, look.shirt, -0.34, 1.42);
      armR = limb('armR', 0.13, 0.46, 0.13, look.shirt, 0.34, 1.42);
    }
    g.position.set(x, 0.22, z);
    g.traverse(function (obj) { obj.userData.decorative = true; });
    scene.add(g);
    return {
      group: g,
      following: false,
      homeX: x,
      homeZ: z,
      armL: armL,
      armR: armR,
      legL: legL,
      legR: legR,
      phase: 0,
      cd: 0.3
    };
  }

  function seedHomies() {
    var looks = [
      { shirt: 0x1f8a4c, pants: 0x1a1a1a, hat: 'bandana' },
      { shirt: 0x2e8b57, pants: 0x1a3c86, hat: 'cap' },
      { shirt: 0x3d6b3a, pants: 0x2c2c2c, hat: 'none' }
    ];
    var spots = [
      [108.4, -34.8],
      [108.6, 1.2],
      [138.4, -34.2]
    ];
    var i;
    for (i = 0; i < spots.length; i++) homies.push(makeHomie(spots[i][0], spots[i][1], looks[i]));
  }

  function makeWarFoe(x, z) {
    var g = dressPerson(0x6a2ca8, 0x1a1a1a);
    if (!g) {
      g = new T.Group();
      function part(w, h, d, col, y) {
        var m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshLambertMaterial({ color: col }));
        m.position.y = y;
        m.castShadow = true;
        g.add(m);
      }
      part(0.5, 0.55, 0.28, 0x6a2ca8, 1.28);
      part(0.28, 0.26, 0.26, 0x4a2c1c, 1.72);
      part(0.4, 0.45, 0.22, 0x1a1a1a, 0.7);
      part(0.36, 0.1, 0.36, 0x2a1048, 1.9);
    }
    g.position.set(x, 0.22, z);
    scene.add(g);
    return { group: g, hp: 70, shown: true, cd: 0.5 };
  }

  function boot(nextScene, nextWorld) {
    scene = nextScene;
    world = nextWorld;
    seedTags();
    seedHomies();
    load();
    var i;
    for (i = 0; i < tags.length; i++) {
      if (tags[i].grove && tags[i].color !== '#3ddc6a') {
        scene.remove(tags[i].mesh);
        tags[i].color = '#3ddc6a';
        tags[i].mesh = tagMesh(tags[i].x, tags[i].z, tags[i].yaw, '#3ddc6a');
      } else if (tags[i].grove) {
        scene.remove(tags[i].mesh);
        tags[i].mesh = tagMesh(tags[i].x, tags[i].z, tags[i].yaw, '#3ddc6a');
      }
    }
    var ix;
    var iz;
    for (ix = 0; ix < 9; ix++) {
      for (iz = 0; iz < 9; iz++) {
        if (isGrove(ix, iz)) owned[keyOf(ix, iz)] = 1;
      }
    }
  }

  function nearestTag(x, z) {
    var best = null;
    var bestD = 7.5;
    var i;
    for (i = 0; i < tags.length; i++) {
      var dx = tags[i].x - x;
      var dz = tags[i].z - z;
      var d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; best = tags[i]; }
    }
    return best;
  }

  function nearestHomie(x, z) {
    var best = null;
    var bestD = 10;
    var i;
    for (i = 0; i < homies.length; i++) {
      var dx = homies[i].group.position.x - x;
      var dz = homies[i].group.position.z - z;
      var d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; best = homies[i]; }
    }
    return best;
  }

  function sprayedCount() {
    var n = 0;
    var i;
    for (i = 0; i < tags.length; i++) if (tags[i].grove) n += 1;
    return n;
  }

  function nearShop(x, z) {
    var i;
    var list = (world && world.stations) || [];
    for (i = 0; i < list.length; i++) {
      var st = list[i];
      if (st.kind !== 'diner' && st.kind !== 'pizza' && st.kind !== 'barber' && st.kind !== 'clothes') continue;
      var dx = st.x - x;
      var dz = st.z - z;
      if (dx * dx + dz * dz < 49) return true;
    }
    var shops = (world && world.shops) || [];
    for (i = 0; i < shops.length; i++) {
      var shop = shops[i];
      if (shop.id !== 'diner' && shop.id !== 'pizza' && shop.id !== 'barber' && shop.id !== 'clothes') continue;
      var sx = shop.x - x;
      var sz = shop.z - z;
      if (sx * sx + sz * sz < 64) return true;
    }
    return false;
  }

  function prompt(x, z) {
    var tag = nearestTag(x, z);
    if (tag && !tag.grove) return 'E — Spray over the purple tag  ' + sprayedCount() + '/' + tags.length;
    var pal = nearestHomie(x, z);
    if (pal && !pal.following) return 'E — Recruit Grove homie';
    var block = blockAt(x, z);
    var busy = window.CityLife && window.CityLife.state && window.CityLife.state().active;
    if (block && !owned[block.key] && !war && !busy && !nearShop(x, z)) return 'E — Start a turf war on this block';
    if (war) return 'Turf war  wave ' + war.wave + '/' + war.waves + '  ' + livingWar() + ' left';
    return '';
  }

  function livingWar() {
    var n = 0;
    var i;
    for (i = 0; i < warFoes.length; i++) if (warFoes[i].shown && warFoes[i].hp > 0) n += 1;
    return n;
  }

  function spawnWave() {
    var i;
    var count = 3 + war.wave;
    var cx = OX + (war.ix + 0.5) * CELL;
    var cz = OZ + (war.iz + 0.5) * CELL;
    for (i = 0; i < count; i++) {
      var ang = (i / count) * Math.PI * 2;
      warFoes.push(makeWarFoe(cx + Math.cos(ang) * 8, cz + Math.sin(ang) * 8));
    }
  }

  function clearWarFoes() {
    var i;
    for (i = 0; i < warFoes.length; i++) {
      warFoes[i].shown = false;
      warFoes[i].group.visible = false;
    }
    warFoes = [];
  }

  function startWar(x, z, api) {
    var block = blockAt(x, z);
    if (!block || owned[block.key] || war) return false;
    war = { ix: block.ix, iz: block.iz, key: block.key, wave: 1, waves: 3 };
    spawnWave();
    if (api && api.popup) api.popup('Turf war. Hold this block.', '#c45cff');
    return true;
  }

  function finishWar(api) {
    if (!war) return;
    owned[war.key] = 1;
    var dist = districtOf(war.ix, war.iz);
    turf[dist] = Math.min(1, (turf[dist] || 0.3) + 0.18);
    turf.grove = Math.min(1, turf.grove + 0.04);
    var pay = 140 + war.waves * 20;
    if (window.CityLife && window.CityLife.payIn) window.CityLife.payIn(pay);
    if (api && api.popup) api.popup('Block is Grove. +$' + pay, '#3ddc6a');
    war = null;
    clearWarFoes();
    save();
  }

  function use(x, z, api) {
    var tag = nearestTag(x, z);
    if (tag && !tag.grove) {
      if (sprayCd > 0) return false;
      tag.grove = true;
      tag.color = '#3ddc6a';
      scene.remove(tag.mesh);
      tag.mesh = tagMesh(tag.x, tag.z, tag.yaw, '#3ddc6a');
      turf.grove = Math.min(1, turf.grove + 0.04);
      save();
      sprayCd = 0.6;
      if (api && api.popup) api.popup('Grove tag  ' + sprayedCount() + '/' + tags.length, '#3ddc6a');
      if (window.CityLife && window.CityLife.payIn) window.CityLife.payIn(40);
      return true;
    }
    var pal = nearestHomie(x, z);
    if (pal && !pal.following) {
      pal.following = true;
      sprayCd = 0.4;
      save();
      if (api && api.popup) api.popup('Homie rides with you.', '#8fd18a');
      return true;
    }
    if (!nearShop(x, z) && startWar(x, z, api)) {
      sprayCd = 0.5;
      return true;
    }
    return false;
  }

  function nearestEnemy(x, z, range) {
    var best = null;
    var bestD = range * range;
    var i;
    if (!war) {
      var foes = (window.CityLife && window.CityLife.foes) ? window.CityLife.foes() : [];
      for (i = 0; i < foes.length; i++) {
        var dx = foes[i].x - x;
        var dz = foes[i].z - z;
        var d = dx * dx + dz * dz;
        if (d < bestD) { bestD = d; best = foes[i]; }
      }
      var cops = (window.CrimeCity && window.CrimeCity.cops) ? window.CrimeCity.cops() : [];
      for (i = 0; i < cops.length; i++) {
        if (!cops[i] || cops[i].shown === false) continue;
        var cx = cops[i].x - x;
        var cz = cops[i].z - z;
        var cd = cx * cx + cz * cz;
        if (cd < bestD) { bestD = cd; best = { x: cops[i].x, z: cops[i].z, cop: cops[i] }; }
      }
    }
    for (i = 0; i < warFoes.length; i++) {
      if (!warFoes[i].shown) continue;
      var wx = warFoes[i].group.position.x - x;
      var wz = warFoes[i].group.position.z - z;
      var wd = wx * wx + wz * wz;
      if (wd < bestD) {
        bestD = wd;
        best = { x: warFoes[i].group.position.x, z: warFoes[i].group.position.z, war: warFoes[i] };
      }
    }
    return best;
  }

  function hurtWar(x, z, dmg) {
    var hit = false;
    var i;
    for (i = 0; i < warFoes.length; i++) {
      var unit = warFoes[i];
      if (!unit.shown || unit.hp <= 0) continue;
      var dx = unit.group.position.x - x;
      var dz = unit.group.position.z - z;
      if (dx * dx + dz * dz < 12) {
        unit.hp -= dmg || 28;
        hit = true;
        if (unit.hp <= 0) {
          unit.shown = false;
          unit.group.visible = false;
        }
      }
    }
    return hit;
  }

  function stepHomie(h, dt, api) {
    h.phase += dt * 2.4;
    h.cd = Math.max(0, h.cd - dt);
    var inCar = !!(api && api.inCar);
    if (h.following && inCar && h.group.parent && h.group.parent !== scene) {
      h.group.visible = true;
      h.cd = Math.max(0, h.cd - dt);
      if (h.cd <= 0) {
        var rideFoe = nearestEnemy(h.group.getWorldPosition(stepHomie._p || (stepHomie._p = new T.Vector3())).x, h.group.getWorldPosition(stepHomie._p).z, 18);
        if (rideFoe) {
          var wp = h.group.getWorldPosition(stepHomie._p);
          h.cd = 0.55;
          if (api && api.shot) api.shot(wp.x, 1.35, wp.z, rideFoe.x, 1.2, rideFoe.z, 0x9dff6a);
          if (rideFoe.war) hurtWar(rideFoe.x, rideFoe.z, 18);
          else if (rideFoe.cop && rideFoe.cop.hurt) rideFoe.cop.hurt(16);
          else if (window.CityLife && window.CityLife.damageFromShot) {
            window.CityLife.damageFromShot(function (ex, ez) {
              var ddx = ex - rideFoe.x;
              var ddz = ez - rideFoe.z;
              return ddx * ddx + ddz * ddz < 4;
            }, 16);
          }
        }
      }
      return;
    }
    if (h.following && inCar) {
      h.group.visible = false;
      return;
    }
    h.group.visible = true;
    var px = api && api.x;
    var pz = api && api.z;
    var yaw = (api && api.yaw) || 0;
    if (!h.following && window.CrimeCity && window.CrimeCity.cam && px != null) {
      var idleCam = window.CrimeCity.cam();
      if (blocksCameraLine(h.group.position.x, h.group.position.z, px, pz, idleCam)) h.group.visible = false;
    }
    var slot = homies.indexOf(h);
    var beside = followBeside(slot, homies.length, px, pz, yaw);
    var tx = h.following ? beside.x : h.homeX;
    var tz = h.following ? beside.z : h.homeZ;
    if (h.following && window.CrimeCity && window.CrimeCity.cam) {
      var cam = window.CrimeCity.cam();
      var cdx = cam.x - h.group.position.x;
      var cdz = cam.z - h.group.position.z;
      if (cdx * cdx + cdz * cdz < 2.05 * 2.05 || blocksCameraLine(h.group.position.x, h.group.position.z, px, pz, cam)) h.group.visible = false;
    }
    var hx = h.group.position.x;
    var hz = h.group.position.z;
    if (h.group.parent && h.group.parent !== scene) {
      var wp = h.group.getWorldPosition(stepHomie._w || (stepHomie._w = new T.Vector3()));
      hx = wp.x;
      hz = wp.z;
    }
    var dx = tx - hx;
    var dz = tz - hz;
    var len = Math.sqrt(dx * dx + dz * dz) || 1;
    var camNow = window.CrimeCity && window.CrimeCity.cam ? window.CrimeCity.cam() : null;
    if (h.following && (len > 8 || (camNow && blocksCameraLine(hx, hz, px, pz, camNow)))) {
      if (h.group.parent && h.group.parent !== scene) {
        h.group.parent.remove(h.group);
        scene.add(h.group);
        h.group.scale.setScalar(1.48);
      }
      h.group.position.x = tx;
      h.group.position.z = tz;
      hx = tx;
      hz = tz;
      dx = 0;
      dz = 0;
      len = 0;
      if (camNow) h.group.visible = !blocksCameraLine(hx, hz, px, pz, camNow);
    }
    if (len > 0.45) {
      var pace = h.following ? (len > 18 ? 18 : 7.6) : 1.2;
      h.group.position.x += dx / len * pace * dt;
      h.group.position.z += dz / len * pace * dt;
      h.group.rotation.y = Math.atan2(dx, dz);
      var walk = Math.sin(h.phase * 2.2);
      if (h.legL) h.legL.rotation.x = walk * 0.7;
      if (h.legR) h.legR.rotation.x = -walk * 0.7;
    } else {
      if (h.legL) h.legL.rotation.x = 0;
      if (h.legR) h.legR.rotation.x = 0;
    }
    if (h.following && h.cd <= 0) {
      var foe = nearestEnemy(h.group.position.x, h.group.position.z, war ? 22 : 16);
      if (foe) {
        h.cd = 0.55;
        h.group.rotation.y = Math.atan2(foe.x - h.group.position.x, foe.z - h.group.position.z);
        if (api && api.shot) api.shot(h.group.position.x, 1.35, h.group.position.z, foe.x, 1.2, foe.z, 0x9dff6a);
        if (foe.war) hurtWar(foe.x, foe.z, 18);
        else if (foe.cop && foe.cop.hurt) foe.cop.hurt(16);
        else if (window.CityLife && window.CityLife.damageFromShot) {
          window.CityLife.damageFromShot(function (ex, ez) {
            var ddx = ex - foe.x;
            var ddz = ez - foe.z;
            return ddx * ddx + ddz * ddz < 4;
          }, 16);
        }
      }
    }
  }

  function stepWar(dt, api) {
    if (!war) return;
    var i;
    var px = api && api.x;
    var pz = api && api.z;
    for (i = 0; i < warFoes.length; i++) {
      var unit = warFoes[i];
      if (!unit.shown) continue;
      var dx = px - unit.group.position.x;
      var dz = pz - unit.group.position.z;
      var len = Math.sqrt(dx * dx + dz * dz) || 1;
      if (len > 2.2) {
        unit.group.position.x += dx / len * 3.4 * dt;
        unit.group.position.z += dz / len * 3.4 * dt;
        unit.group.rotation.y = Math.atan2(dx, dz);
      }
      unit.cd -= dt;
      if (unit.cd <= 0 && len < 14) {
        unit.cd = 0.85;
        if (api && api.shot) api.shot(unit.group.position.x, 1.4, unit.group.position.z, px, 1.1, pz, 0xc45cff);
        if (api && api.hurt && len < 12) api.hurt(9);
      }
    }
    if (livingWar() === 0) {
      if (war.wave >= war.waves) finishWar(api);
      else {
        war.wave += 1;
        spawnWave();
        if (api && api.popup) api.popup('Wave ' + war.wave, '#c45cff');
      }
    }
  }

  function step(dt, api) {
    sprayCd = Math.max(0, sprayCd - dt);
    hop = Math.max(0, hop - dt);
    nitro = Math.max(0, nitro - dt);
    var i;
    for (i = 0; i < homies.length; i++) stepHomie(homies[i], dt, api);
    stepWar(dt, api);
    var chip = document.getElementById('tagChip');
    if (chip) chip.textContent = 'Tags ' + sprayedCount() + '/' + tags.length;
  }

  function bunnyHop() {
    hop = 0.42;
    return hop;
  }

  function hopY() {
    return hop > 0 ? Math.sin((0.42 - hop) / 0.42 * Math.PI) * 0.85 : 0;
  }

  function fireNitro() {
    nitro = 1.4;
  }

  function nitroOn() {
    return nitro > 0;
  }

  function mapTint(district, block) {
    if (block) {
      var ix = Math.round((block.x - OX) / CELL - 0.5);
      var iz = Math.round((block.z - OZ) / CELL - 0.5);
      if (owned[keyOf(ix, iz)] || isGrove(ix, iz)) return 'rgba(46, 196, 92, 0.72)';
      return 'rgba(168, 72, 230, 0.62)';
    }
    if (district === 'grove') return turf.grove >= 0.55 ? 'rgba(46, 196, 92, 0.72)' : 'rgba(168, 72, 230, 0.62)';
    var g = turf[district];
    if (g != null && g >= 0.55) return 'rgba(46, 196, 92, 0.62)';
    return 'rgba(168, 72, 230, 0.62)';
  }

  function turfState() {
    return turf;
  }

  window.Drop1Play = {
    boot: boot,
    step: step,
    prompt: prompt,
    use: use,
    bunnyHop: bunnyHop,
    hopY: hopY,
    fireNitro: fireNitro,
    nitroOn: nitroOn,
    mapTint: mapTint,
    turf: turfState,
    homies: function () { return homies; },
    tags: function () { return { sprayed: sprayedCount(), total: tags.length }; },
    war: function () { return war; },
    followSnap: function (x, z, yaw) {
      var i;
      for (i = 0; i < homies.length; i++) {
        if (!homies[i].following) continue;
        if (homies[i].group.parent && homies[i].group.parent !== scene) {
          homies[i].group.parent.remove(homies[i].group);
          scene.add(homies[i].group);
        }
        var beside = followBeside(i, homies.length, x, z, yaw || 0);
        homies[i].group.position.set(beside.x, 0.22, beside.z);
        homies[i].group.scale.setScalar(1.48);
        var cam = window.CrimeCity && window.CrimeCity.cam ? window.CrimeCity.cam() : null;
        homies[i].group.visible = !(cam && blocksCameraLine(beside.x, beside.z, x, z, cam));
        homies[i].cd = 0;
      }
    },
    warFoes: function () {
      var out = [];
      var i;
      for (i = 0; i < warFoes.length; i++) {
        if (!warFoes[i].shown) continue;
        out.push({ x: warFoes[i].group.position.x, z: warFoes[i].group.position.z, hp: warFoes[i].hp });
      }
      return out;
    },
    hurtWar: hurtWar,
    owned: function () { return owned; },
    driving: function () { return !!window.__crimeDriving; },
    seat: function (carGroup) {
      var i;
      var seat = 0;
      for (i = 0; i < homies.length; i++) {
        if (!homies[i].following) continue;
        if (homies[i].group.parent) homies[i].group.parent.remove(homies[i].group);
        carGroup.add(homies[i].group);
        homies[i].group.position.set(seat % 2 ? 0.42 : -0.42, 0.02, -0.35 - Math.floor(seat / 2) * 0.55);
        homies[i].group.scale.set(0.92, 0.78, 0.92);
        if (homies[i].legL) homies[i].legL.rotation.x = -1.2;
        if (homies[i].legR) homies[i].legR.rotation.x = -1.2;
        homies[i].group.visible = true;
        seat += 1;
      }
    },
    unseat: function (x, z) {
      var i;
      var yaw = (window.CrimeCity && window.CrimeCity.player) ? (window.CrimeCity.player().yaw || 0) : 0;
      for (i = 0; i < homies.length; i++) {
        if (homies[i].group.parent && homies[i].group.parent !== scene) {
          homies[i].group.parent.remove(homies[i].group);
          scene.add(homies[i].group);
        }
        if (homies[i].following) {
          var beside = followBeside(i, homies.length, x, z, yaw);
          homies[i].group.position.set(beside.x, 0.22, beside.z);
        }
        if (homies[i].legL) homies[i].legL.rotation.x = 0;
        if (homies[i].legR) homies[i].legR.rotation.x = 0;
        homies[i].group.scale.setScalar(1.48);
        var cam = window.CrimeCity && window.CrimeCity.cam ? window.CrimeCity.cam() : null;
        homies[i].group.visible = !(homies[i].following && cam && blocksCameraLine(homies[i].group.position.x, homies[i].group.position.z, x, z, cam));
      }
    }
  };
})();
