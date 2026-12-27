/*
 * Places the gun-store and robbery helpers into the city.
 * GunStore, StoreRobbery, and StoreIcons stay data-only.
 * This file builds the rooms, the buy menu, the clerks, and the blips.
 */
(function () {
  'use strict';

  var T = window.THREE;
  var pegs = {};
  var clerks = {};
  var robVis = {};
  var root = null;
  var here = { x: 0, z: 0 };
  var robHold = null;
  var shotClock = 0;
  var worldRef = null;

  function dist(ax, az, bx, bz) {
    var dx = ax - bx;
    var dz = az - bz;
    return Math.sqrt(dx * dx + dz * dz);
  }

  function mat(color) {
    return new T.MeshLambertMaterial({ color: color });
  }

  function addBox(parent, w, h, d, color, x, y, z) {
    var mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat(color));
    mesh.position.set(x, y, z);
    mesh.userData.decorative = true;
    parent.add(mesh);
    return mesh;
  }

  function solid(scene, buildings, w, h, d, x, y, z) {
    var mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat(0x1d4e89));
    mesh.position.set(x, y, z);
    mesh.userData.kind = 'building';
    scene.add(mesh);
    buildings.push(mesh);
    return mesh;
  }

  function inside(room, x, z) {
    return !!room && x > room.minX && x < room.maxX && z > room.minZ && z < room.maxZ;
  }

  function roomOf(id) {
    var spot = window.GunStore.get(id);
    return spot ? spot.room : null;
  }

  function storeAt(x, z) {
    var spots = window.GunStore.spots();
    var i;
    for (i = 0; i < spots.length; i++) {
      if (inside(roomOf(spots[i].id), x, z)) return spots[i].id;
    }
    return null;
  }

  function buildShell(scene, world, id) {
    var spot = window.GunStore.get(id);
    if (!spot) return;
    var room = spot.room;
    var door = { x: spot.x, z: spot.z };
    var h = Math.max(2.8, room.ceilingY - room.floorY);
    var y = room.floorY + h / 2;
    var south = Math.abs(door.z - room.minZ);
    var north = Math.abs(door.z - room.maxZ);
    var west = Math.abs(door.x - room.minX);
    var east = Math.abs(door.x - room.maxX);
    var side = 's';
    var best = south;
    if (north < best) { side = 'n'; best = north; }
    if (west < best) { side = 'w'; best = west; }
    if (east < best) side = 'e';
    var buildings = world.buildings;
    var width = room.maxX - room.minX;
    var depth = room.maxZ - room.minZ;
    var gap = 2.3;
    var midX = (room.minX + room.maxX) / 2;
    var midZ = (room.minZ + room.maxZ) / 2;
    function wallX(z, closed) {
      if (closed) {
        solid(scene, buildings, width, h, 0.35, midX, y, z);
        return;
      }
      var left = door.x - gap / 2 - room.minX;
      var right = room.maxX - (door.x + gap / 2);
      if (left > 0.4) solid(scene, buildings, left, h, 0.35, room.minX + left / 2, y, z);
      if (right > 0.4) solid(scene, buildings, right, h, 0.35, room.maxX - right / 2, y, z);
    }
    function wallZ(x, closed) {
      if (closed) {
        solid(scene, buildings, 0.35, h, depth, x, y, midZ);
        return;
      }
      var left = door.z - gap / 2 - room.minZ;
      var right = room.maxZ - (door.z + gap / 2);
      if (left > 0.4) solid(scene, buildings, 0.35, h, left, x, y, room.minZ + left / 2);
      if (right > 0.4) solid(scene, buildings, 0.35, h, right, x, y, room.maxZ - right / 2);
    }
    wallZ(room.minX, side !== 'w');
    wallZ(room.maxX, side !== 'e');
    wallX(room.minZ, side !== 's');
    wallX(room.maxZ, side !== 'n');
    var floor = new T.Mesh(
      new T.BoxGeometry(width - 0.8, 0.08, depth - 0.8),
      mat(0x6b4428)
    );
    floor.position.set((room.minX + room.maxX) / 2, room.floorY, (room.minZ + room.maxZ) / 2);
    floor.userData.decorative = true;
    scene.add(floor);
    world.rooms.push({
      minX: room.minX + 0.4,
      maxX: room.maxX - 0.4,
      minZ: room.minZ + 0.4,
      maxZ: room.maxZ - 0.4,
      floorY: room.floorY,
      ceilingY: room.ceilingY
    });
    var sign = new T.Mesh(new T.BoxGeometry(3.2, 0.7, 0.12), mat(0xe23b3b));
    sign.position.set(door.x, room.floorY + 2.6, door.z);
    sign.userData.decorative = true;
    scene.add(sign);
  }

  function buildGun(scene, id) {
    var props = window.GunStore.props(id);
    if (!props) return;
    var counter = new T.Group();
    addBox(counter, props.counter.w, props.counter.h, props.counter.d, props.counter.color, 0, 0, 0);
    counter.position.set(props.counter.x, props.counter.y, props.counter.z);
    counter.rotation.y = props.counter.yaw;
    scene.add(counter);
    var wall = new T.Group();
    addBox(wall, props.gunWall.w, props.gunWall.h, props.gunWall.d, props.gunWall.color, 0, 0, 0);
    wall.position.set(props.gunWall.x, props.gunWall.y, props.gunWall.z);
    wall.rotation.y = props.gunWall.yaw;
    scene.add(wall);
    var guns = [];
    var i;
    for (i = 0; i < props.gunWall.pegs.length; i++) {
      var peg = props.gunWall.pegs[i];
      var mesh = new T.Mesh(new T.BoxGeometry(0.08, 0.16, 0.55), mat(0xf4f1ea));
      mesh.position.set(peg.x, peg.y, peg.z);
      mesh.userData.decorative = true;
      scene.add(mesh);
      guns.push(mesh);
    }
    pegs[id] = guns;
    var lamp = new T.PointLight(0xffe6c4, 1.5, 14, 1.4);
    lamp.position.set(props.counter.x, 2.6, props.counter.z);
    scene.add(lamp);
    var clerk = new T.Group();
    addBox(clerk, 0.5, 0.7, 0.28, props.clerk.skin, 0, 1.45, 0);
    addBox(clerk, 0.58, 0.7, 0.32, props.clerk.vest, 0, 0.85, 0);
    addBox(clerk, 0.5, 0.55, 0.28, props.clerk.pants, 0, 0.35, 0);
    var shotgun = addBox(clerk, 0.08, 0.08, 0.7, 0x6b3a1f, 0.28, 1.15, 0.2);
    shotgun.visible = false;
    clerk.position.set(props.clerk.x, props.clerk.y, props.clerk.z);
    clerk.rotation.y = props.clerk.yaw;
    scene.add(clerk);
    clerks[id] = { group: clerk, gun: shotgun };
  }

  function buildRobbery(scene) {
    var spots = window.StoreRobbery.spots();
    var i;
    for (i = 0; i < spots.length; i++) {
      var spot = spots[i];
      var clerk = new T.Group();
      addBox(clerk, 0.46, 0.68, 0.26, 0xe4d3b0, 0, 1.4, 0);
      addBox(clerk, 0.52, 0.6, 0.28, 0x3d4a44, 0, 0.75, 0);
      var hands = addBox(clerk, 0.7, 0.08, 0.08, 0xe4d3b0, 0, 1.55, 0.16);
      hands.visible = false;
      clerk.position.set(spot.registerX, 0.22, spot.registerZ);
      clerk.rotation.y = spot.registerYaw;
      scene.add(clerk);
      var clerkLamp = new T.PointLight(0xffe2b8, 1.55, 11, 1.45);
      clerkLamp.position.set(spot.registerX, 2.55, spot.registerZ);
      scene.add(clerkLamp);
      var customer = null;
      var watched = spot.kind === 'bank' || spot.kind === 'jewelry' || i % 2 === 0;
      if (watched) {
        customer = new T.Group();
        addBox(customer, 0.42, 0.64, 0.24, 0xd7b899, 0, 1.35, 0);
        addBox(customer, 0.48, 0.55, 0.26, 0x1f4e79, 0, 0.72, 0);
        customer.position.set(spot.registerX + 1.3, 0.22, spot.registerZ);
        customer.rotation.y = Math.atan2(spot.x - (spot.registerX + 1.3), spot.z - spot.registerZ);
        scene.add(customer);
      }
      robVis[spot.id] = {
        id: spot.id,
        kind: spot.kind,
        clerk: clerk,
        hands: hands,
        customer: customer,
        homeX: spot.registerX,
        homeZ: spot.registerZ,
        yaw: spot.registerYaw,
        run: 0
      };
    }
  }

  function ensureMenu() {
    if (root) return;
    var style = document.createElement('style');
    style.textContent = '#gtaShop{position:fixed;left:50%;top:70px;transform:translateX(-50%);z-index:40;width:min(420px,70vw);max-height:42vh;overflow:auto;background:#1c2430;color:#f4f1ea;border:2px solid #12161c;border-radius:12px;padding:8px 10px;font:700 14px/1.25 sans-serif;display:none}#gtaShop h2{margin:0 0 4px;font-size:14px;letter-spacing:.06em}#gtaShop .row{display:flex;justify-content:space-between;gap:8px;padding:3px 6px;border-radius:6px}#gtaShop .row.on{background:#e23b3b;color:#12161c}#gtaShop .hint{margin-top:4px;font-size:12px;font-weight:600;opacity:.85}@media (max-height:520px){#gtaShop{top:4px;max-height:168px;width:min(340px,58vw)}}';
    document.head.appendChild(style);
    root = document.createElement('div');
    root.id = 'gtaShop';
    document.body.appendChild(root);
  }

  function paintMenu() {
    if (!root) return;
    var menu = window.GunStore.menu();
    if (!menu) {
      root.style.display = 'none';
      return;
    }
    var html = '<h2>' + menu.name + '</h2>';
    var i;
    for (i = 0; i < menu.items.length; i++) {
      var item = menu.items[i];
      var tag = item.full ? 'FULL' : (item.owned ? ('AMMO $' + item.refill) : ('$' + item.price));
      html += '<div class="row' + (i === menu.index ? ' on' : '') + '"><span>' + item.name + '</span><span>' + tag + '</span></div>';
    }
    var cash = window.CityLife && window.CityLife.money ? window.CityLife.money() : 0;
    html += '<div class="hint">' + menu.prompt + ' · Cash $' + cash + '</div>';
    root.innerHTML = html;
    root.style.display = 'block';
    var guns = pegs[menu.storeId] || [];
    for (i = 0; i < guns.length; i++) {
      guns[i].scale.set(1, i === menu.index ? 1.35 : 1, 1);
    }
  }

  function paintClerk() {
    var menu = window.GunStore.menu();
    var id;
    for (id in clerks) {
      if (!clerks[id] || !clerks[id].gun) continue;
      clerks[id].gun.visible = !!(menu && menu.storeId === id && menu.clerk && menu.clerk.hostile);
    }
  }

  function boot(scene, world) {
    worldRef = world;
    T = window.THREE;
    if (!T || !window.GunStore || !window.StoreRobbery) return;
    var spots = window.GunStore.spots();
    var i;
    for (i = 0; i < spots.length; i++) {
      if (spots[i].id !== 'grove') buildShell(scene, world, spots[i].id);
      buildGun(scene, spots[i].id);
    }
    buildRobbery(scene);
    if (document.body) ensureMenu();
    restore();
  }

  function restore() {
    if (!window.GunStore || !window.CityLife || !window.CityLife.guns) return;
    var guns = window.CityLife.guns();
    var ammo = window.CityLife.ammoPack ? window.CityLife.ammoPack() : {};
    window.GunStore.reset();
    window.GunStore.open('grove');
    var list = window.GunStore.catalog();
    var i;
    for (i = 0; i < list.length; i++) {
      var id = list[i].id;
      if (!guns[id]) continue;
      window.GunStore.buy(id, 1000000);
      if (ammo[id]) window.GunStore.noteAmmo(id, ammo[id].mag, ammo[id].reserve);
    }
    window.GunStore.close();
    paintMenu();
  }

  function menuOpen() {
    return !!(window.GunStore && window.GunStore.menu());
  }

  function atDoor(x, z) {
    if (window.GunStore && window.GunStore.nearest(x, z)) return true;
    if (!window.GunStore) return false;
    var spots = window.GunStore.spots();
    var i;
    for (i = 0; i < spots.length; i++) {
      var room = window.GunStore.get(spots[i].id);
      room = room && room.room;
      if (room && x > room.minX && x < room.maxX && z > room.minZ && z < room.maxZ) return true;
    }
    return false;
  }

  function confirm(x, z) {
    if (!window.GunStore) return null;
    var menu = window.GunStore.menu();
    if (menu && menu.locked) return { ok: false, reason: 'locked' };
    if (!menu) {
      var door = window.GunStore.nearest(x, z);
      if (!door) {
        var spots = window.GunStore.spots();
        var si;
        for (si = 0; si < spots.length; si++) {
          var got = window.GunStore.get(spots[si].id);
          var room = got && got.room;
          if (room && x > room.minX && x < room.maxX && z > room.minZ && z < room.maxZ) {
            door = spots[si];
            break;
          }
        }
      }
      if (!door) return null;
      window.GunStore.open(door.id);
      paintMenu();
      return { ok: true, opened: true, storeId: door.id };
    }
    var cash = window.CityLife && window.CityLife.money ? window.CityLife.money() : 0;
    var result = window.GunStore.buy(cash);
    if (result.ok && window.CityLife) {
      if (window.CityLife.trySpend) window.CityLife.trySpend(result.cost);
      if (window.CityLife.rememberGun && result.weapon) {
        window.CityLife.rememberGun(result.weapon.id, {
          mag: result.weapon.magSize,
          reserve: result.weapon.reserveMax
        });
      }
    }
    paintMenu();
    return result;
  }

  function cycle(dir) {
    if (!window.GunStore || !window.GunStore.menu()) return;
    window.GunStore.cycle(dir);
    paintMenu();
  }

  function close() {
    if (window.GunStore) window.GunStore.close();
    paintMenu();
    paintClerk();
  }

  function shotInside(x, z) {
    var id = storeAt(x, z);
    if (!id) return false;
    var menu = window.GunStore.menu();
    if (!menu) return false;
    if (menu.storeId !== id) return false;
    window.GunStore.aim(true);
    shotClock = 0.45;
    paintMenu();
    paintClerk();
    return true;
  }

  function camera() {
    var menu = window.GunStore && window.GunStore.menu();
    if (!menu) return null;
    var props = window.GunStore.props(menu.storeId);
    if (!props || !props.gunWall.pegs[menu.index]) return null;
    var peg = props.gunWall.pegs[menu.index];
    var clerk = props.clerk;
    var store = window.GunStore.get(menu.storeId);
    var yaw = store && store.anchor ? store.anchor.yaw : 0;
    var fx = Math.sin(yaw);
    var fz = Math.cos(yaw);
    var cx = clerk ? clerk.x : props.counter.x;
    var cz = clerk ? clerk.z : props.counter.z;
    var camX = cx + fx * 3.05 + Math.cos(yaw) * 1.15;
    var camZ = cz + fz * 3.05 - Math.sin(yaw) * 1.15;
    var room = store && store.room;
    if (room) {
      if (camX < room.minX + 0.42) camX = room.minX + 0.42;
      if (camX > room.maxX - 0.42) camX = room.maxX - 0.42;
      if (camZ < room.minZ + 0.42) camZ = room.minZ + 0.42;
      if (camZ > room.maxZ - 0.42) camZ = room.maxZ - 0.42;
    }
    return {
      x: camX,
      y: 2.68,
      z: camZ,
      lookX: cx,
      lookY: 1.42,
      lookZ: cz
    };
  }

  function icons() {
    var out = [];
    if (!window.StoreIcons) return out;
    var guns = window.GunStore ? window.GunStore.spots() : [];
    var shops = window.StoreRobbery ? window.StoreRobbery.spots() : [];
    var i;
    for (i = 0; i < guns.length; i++) {
      var pin = window.StoreIcons.gpsTarget(guns[i].x, guns[i].z, 'gun');
      if (pin) out.push({ kind: 'gun', x: pin.x, z: pin.z, name: pin.label });
    }
    for (i = 0; i < shops.length; i++) {
      var shop = window.StoreIcons.gpsTarget(shops[i].x, shops[i].z, shops[i].kind);
      if (shop) out.push({ kind: shop.id, x: shop.x, z: shop.z, name: shop.label });
    }
    return out;
  }

  function snap(x, z) {
    if (!window.StoreIcons) return null;
    var best = null;
    var bestD = 18;
    function consider(list, icon) {
      var i;
      for (i = 0; i < list.length; i++) {
        var d = dist(x, z, list[i].x, list[i].z);
        if (d < bestD) {
          bestD = d;
          best = { x: list[i].x, z: list[i].z, icon: icon || list[i].kind };
        }
      }
    }
    if (window.GunStore) consider(window.GunStore.spots(), 'gun');
    if (window.StoreRobbery) consider(window.StoreRobbery.spots(), null);
    if (!best) return null;
    return window.StoreIcons.gpsTarget(best.x, best.z, best.icon);
  }

  function witnesses(spot, peds, cops) {
    var people = [];
    var i;
    var list = peds || [];
    for (i = 0; i < list.length; i++) {
      var ped = list[i];
      if (!ped || !ped.group || ped.down > 0) continue;
      people.push({
        kind: 'ped',
        x: ped.group.position.x,
        z: ped.group.position.z,
        yaw: ped.group.rotation.y
      });
    }
    list = cops || [];
    for (i = 0; i < list.length; i++) {
      var cop = list[i];
      if (!cop || !cop.mesh || cop.shown === false || cop.hp <= 0) continue;
      people.push({
        kind: 'cop',
        x: cop.mesh.position.x,
        z: cop.mesh.position.z,
        yaw: cop.mesh.rotation.y,
        shown: true
      });
    }
    var id;
    for (id in robVis) {
      var vis = robVis[id];
      if (!vis || id === spot.id) continue;
      if (vis.clerk && vis.clerk.visible !== false) {
        people.push({
          kind: 'clerk',
          id: id,
          x: vis.clerk.position.x,
          z: vis.clerk.position.z,
          yaw: vis.clerk.rotation.y
        });
      }
      if (vis.customer && vis.customer.visible !== false) {
        people.push({
          kind: 'customer',
          id: id,
          x: vis.customer.position.x,
          z: vis.customer.position.z,
          yaw: vis.customer.rotation.y
        });
      }
    }
    var mine = robVis[spot.id];
    if (mine && mine.customer && mine.customer.visible !== false) {
      people.push({
        kind: 'customer',
        id: spot.id,
        x: mine.customer.position.x,
        z: mine.customer.position.z,
        yaw: mine.customer.rotation.y
      });
    }
    return people;
  }

  function step(dt, ctx) {
    var out = { prompt: '', hurt: 0, wanted: 0, popup: null };
    if (!window.GunStore || !window.StoreRobbery) return out;
    var player = ctx || {};
    here.x = player.x || 0;
    here.z = player.z || 0;
    var now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    var menu = window.GunStore.menu();
    if (menu) {
      var spot = window.GunStore.get(menu.storeId);
      var room = spot && spot.room;
      var away = dist(here.x, here.z, spot.x, spot.z) > 5.2 && !inside(room, here.x, here.z);
      if (away) close();
      else {
        paintMenu();
        paintClerk();
        if (menu.locked || (window.GunStore.reaction() && window.GunStore.reaction().hostile)) {
          shotClock -= dt;
          if (shotClock <= 0 && inside(room, here.x, here.z)) {
            shotClock = 0.9;
            out.hurt = 16;
          }
        }
      }
    }
    var id;
    for (id in robVis) {
      var vis = robVis[id];
      if (vis.run > 0) {
        vis.run -= dt;
        vis.clerk.position.x += Math.sin(vis.yaw) * dt * 3.4;
        vis.clerk.position.z += Math.cos(vis.yaw) * dt * 3.4;
        if (vis.run <= 0) vis.clerk.visible = false;
      } else if (!vis.clerk.visible && window.StoreRobbery.ready(id, now)) {
        vis.clerk.visible = true;
        vis.clerk.position.x = vis.homeX;
        vis.clerk.position.z = vis.homeZ;
        if (vis.hands) vis.hands.visible = false;
      }
    }
    if (menuOpen()) return out;
    var attempt = window.StoreRobbery.aimToRob({
      x: here.x,
      z: here.z,
      yaw: player.yaw || 0,
      aiming: !!player.aiming
    }, now);
    if (attempt && attempt.reason === 'cooldown') {
      out.prompt = 'This store is empty. Come back later.';
      robHold = null;
      return out;
    }
    if (!attempt || !attempt.ok) {
      robHold = null;
      var near = window.StoreRobbery.nearest(here.x, here.z, 4);
      if (near && window.StoreRobbery.ready && !window.StoreRobbery.ready(near.id, now)) {
        out.prompt = 'This store is empty. Come back later.';
      } else if (near) out.prompt = 'Aim at the clerk to rob ' + near.name + '.';
      var key;
      for (key in robVis) if (robVis[key].hands) robVis[key].hands.visible = false;
      return out;
    }
    if (!robHold || robHold.id !== attempt.spot.id) robHold = { id: attempt.spot.id, started: now };
    var fill = window.StoreRobbery.bagProgress({
      started: robHold.started,
      bagFill: attempt.bagFill
    }, now);
    var visNow = robVis[attempt.spot.id];
    if (visNow && visNow.hands) visNow.hands.visible = true;
    if (fill < 1) {
      out.prompt = 'Keep aiming. The bag is ' + Math.round(fill * 100) + '% full.';
      return out;
    }
    var people = witnesses(attempt.spot, player.peds, player.cops);
    var stars = window.StoreRobbery.witnessStars(
      attempt.spot,
      people,
      { x: here.x, z: here.z, yaw: player.yaw || 0 },
      player.buildings
    );
    window.StoreRobbery.markRobbed(attempt.spot.id, now);
    if (window.CityLife && window.CityLife.payIn) window.CityLife.payIn(attempt.payout);
    if (visNow) visNow.run = 1.8;
    robHold = null;
    out.wanted = stars;
    out.popup = ['$' + attempt.payout + (stars ? ' · ' + stars + ' stars' : ' · unseen'), stars ? '#e23b3b' : '#3ddc6a'];
    out.prompt = '';
    return out;
  }

  window.StoreWorld = {
    boot: boot,
    restore: restore,
    step: step,
    confirm: confirm,
    cycle: cycle,
    close: close,
    menuOpen: menuOpen,
    atDoor: atDoor,
    shotInside: shotInside,
    camera: camera,
    icons: icons,
    snap: snap,
    witnesses: witnesses
  };
})();
