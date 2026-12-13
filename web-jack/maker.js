/*
 * Map maker integration: play modes, story markers, minimap, and GPS.
 * Camera, palette, and editing live in the map-maker-*.js scripts.
 * Public API: window.CityMaker
 */
(function () {
  'use strict';

  var T = window.THREE;
  var scene = null;
  var root = null;
  var colliders = [];
  var walkers = [];
  var ghost = null;
  var catI = 0;
  var slotI = 0;
  var editing = false;
  var shown = false;
  var rev = 0;
  var hold = { up: 0, down: 0, place: 0, del: 0 };
  var selectRing = null;

  function palette() { return window.MapMakerPalette; }
  function cameraMod() { return window.MapMakerCamera; }
  function edit() { return window.MapMakerEdit; }

  function setNote(text) {
    var el = document.getElementById('makerNote');
    if (!el) return;
    el.textContent = text || '';
    el.hidden = !text;
  }

  function currentType() {
    var cats = palette().categories;
    var cat = cats[catI] || cats[0];
    return cat.items[slotI] || cat.items[0];
  }

  function disposeTree(obj) {
    obj.traverse(function (node) {
      if (node.material && node.userData && node.userData.ownMat && node.material.dispose) node.material.dispose();
      if (node.geometry && node.userData && node.userData.disposeGeo && node.geometry.dispose) node.geometry.dispose();
    });
  }

  function highlight() {
    if (!selectRing) return;
    var selected = edit().selected();
    var objects = edit().objects();
    var obj = null;
    var i;
    for (i = 0; i < objects.length; i++) if (objects[i].id === selected) obj = objects[i];
    selectRing.visible = !!obj;
    if (!obj) return;
    selectRing.position.set(obj.x, 0.45, obj.z);
    var span = Math.max(3, 8 * Math.max(obj.sx || 1, obj.sz || 1));
    selectRing.scale.set(span / 3, 1, span / 3);
  }

  function rebuild() {
    var book = palette();
    var i;
    for (i = root.children.length - 1; i >= 0; i--) {
      disposeTree(root.children[i]);
      root.remove(root.children[i]);
    }
    colliders = [];
    walkers = [];
    var box = book.bounds();
    var spanX = box.maxX - box.minX;
    var spanZ = box.maxZ - box.minZ;
    var home = edit().meta();
    var ground = new T.Mesh(
      new T.PlaneGeometry(spanX + 24, spanZ + 24),
      new T.MeshLambertMaterial({ color: home && home.origin ? 0x3a3e44 : 0x6b8f5a })
    );
    ground.userData.ownMat = 1;
    ground.rotation.x = -Math.PI / 2;
    ground.position.set((box.minX + box.maxX) / 2, 0, (box.minZ + box.maxZ) / 2);
    ground.userData.ground = 1;
    root.add(ground);
    var objects = edit().objects();
    if (objects.length > 160 && book.buildBulk) book.buildBulk(objects, root, colliders);
    else for (i = 0; i < objects.length; i++) book.build(objects[i], root, colliders);
    ghost = new T.Mesh(
      new T.BoxGeometry(2, 2, 2),
      new T.MeshBasicMaterial({ color: 0xffffff, wireframe: true })
    );
    ghost.userData.ownMat = 1;
    ghost.raycast = function () {};
    root.add(ghost);
    selectRing = new T.Mesh(
      new T.BoxGeometry(3, 0.15, 3),
      new T.MeshBasicMaterial({ color: 0xf3d36b, wireframe: true })
    );
    selectRing.userData.ownMat = 1;
    selectRing.raycast = function () {};
    selectRing.visible = false;
    root.add(selectRing);
    highlight();
    paintUi();
  }

  function paintUi() {
    var count = document.getElementById('makerCount');
    if (count) count.textContent = edit().objects().length + ' / ' + palette().cap;
    var cats = document.getElementById('makerCats');
    var slots = document.getElementById('makerSlots');
    if (!cats || !slots) return;
    var buttons = cats.querySelectorAll('button');
    var i;
    for (i = 0; i < buttons.length; i++) buttons[i].classList.toggle('on', i === catI);
    buttons = slots.querySelectorAll('button');
    for (i = 0; i < buttons.length; i++) buttons[i].classList.toggle('on', i === slotI);
  }

  function fillSlots() {
    var slots = document.getElementById('makerSlots');
    if (!slots) return;
    slots.innerHTML = '';
    var items = palette().categories[catI].items;
    var names = palette().names;
    var i;
    for (i = 0; i < items.length; i++) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = (i + 1) + ' ' + names[items[i]];
      btn.setAttribute('data-slot', String(i));
      btn.addEventListener('click', function (e) {
        slotI = +e.currentTarget.getAttribute('data-slot');
        paintUi();
      });
      slots.appendChild(btn);
    }
    paintUi();
  }

  function buildUi() {
    var cats = document.getElementById('makerCats');
    var slots = document.getElementById('makerSlots');
    if (!cats || !slots || cats.childElementCount) return;
    var list = palette().categories;
    var i;
    for (i = 0; i < list.length; i++) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = list[i].name;
      btn.setAttribute('data-cat', String(i));
      btn.addEventListener('click', function (e) {
        catI = +e.currentTarget.getAttribute('data-cat');
        slotI = 0;
        fillSlots();
      });
      cats.appendChild(btn);
    }
    fillSlots();
    bindHold('makerUp', 'up', false);
    bindHold('makerDown', 'down', false);
    bindHold('makerPlace', 'place', true);
    bindHold('makerDelete', 'del', true);
    bindClick('makerColor', function () { edit().color(); });
    bindClick('makerSize', function () { edit().size(); });
    bindClick('makerHeight', function () { edit().height(); });
    bindClick('makerTurn', function () { edit().turn(); });
    bindClick('makerMove', function () {
      var hit = cameraMod().aim();
      if (hit) edit().moveTo(hit.x, hit.z);
    });
    bindClick('makerDeleteSel', function () { edit().remove(edit().selected()); });
    bindClick('makerUndo', function () { edit().undo(); });
    bindClick('makerRedo', function () { edit().redo(); });
    paintUi();
  }

  function bindClick(id, fn) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('click', function (e) {
      e.preventDefault();
      fn();
    });
  }

  function bindHold(id, key, edge) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      hold[key] = 1;
    });
    if (!edge) {
      el.addEventListener('pointerup', function () { hold[key] = 0; });
      el.addEventListener('pointerleave', function () { hold[key] = 0; });
      el.addEventListener('pointercancel', function () { hold[key] = 0; });
    }
  }

  function onEdit(note, dirty) {
    if (dirty) {
      rebuild();
      rev += 1;
    } else highlight();
    if (note) setNote(note);
  }

  function step(dt, input) {
    if (!editing) return;
    input = input || {};
    input.up = (input.up || 0) + hold.up - hold.down;
    var pad = cameraMod().step(dt, input);
    if (input.digit) {
      var items = palette().categories[catI].items;
      if (input.digit <= items.length) slotI = input.digit - 1;
      paintUi();
    }
    if (pad.next) {
      slotI = (slotI + 1) % palette().categories[catI].items.length;
      paintUi();
    }
    if (pad.prev) {
      slotI = (slotI + palette().categories[catI].items.length - 1) % palette().categories[catI].items.length;
      paintUi();
    }
    if (input.undo) edit().undo();
    else if (input.redo) edit().redo();
    else if (input.move) {
      var aim = cameraMod().aim();
      if (aim) edit().moveTo(aim.x, aim.z);
    }
    var wantPlace = !!(input.place || hold.place || pad.place);
    var wantDel = !!(input.remove || hold.del || pad.del);
    hold.place = 0;
    hold.del = 0;
    if (wantDel) {
      edit().remove(cameraMod().pick(root) || edit().selected());
    } else if (wantPlace) {
      var picked = cameraMod().pick(root);
      var hit = cameraMod().aim();
      var book = palette();
      if (picked && hit) {
        var objects = edit().objects();
        var obj = null;
        var n;
        for (n = 0; n < objects.length; n++) if (objects[n].id === picked) obj = objects[n];
        var dist = obj ? Math.hypot(obj.x - hit.x, obj.z - hit.z) : 99;
        if (dist < 8) edit().select(picked);
        else edit().place(currentType(), hit.x, hit.z);
      } else if (hit) edit().place(currentType(), hit.x, hit.z);
    }
    if (ghost) cameraMod().ghost(ghost, currentType());
  }

  function hex(color) {
    var text = (color >>> 0).toString(16);
    while (text.length < 6) text = '0' + text;
    return '#' + text;
  }

  function roadNodes(objects, book) {
    var tiles = [];
    var i;
    for (i = 0; i < objects.length; i++) {
      var obj = objects[i];
      if (!book.isRoad(obj.type)) continue;
      var mask = book.maskOf(obj);
      if (!(obj.sz > 2.2)) {
        tiles.push({ x: obj.x, z: obj.z, mask: mask });
        continue;
      }
      var yaw = obj.rot * Math.PI / 2;
      var len = 15.8 * obj.sz;
      var count = Math.max(1, Math.round(len / 16));
      var spacing = len / count;
      if (spacing > 18) {
        count += 1;
        spacing = len / count;
      }
      var step;
      for (step = 0; step < count; step++) {
        var localZ = -len / 2 + (step + 0.5) * spacing;
        tiles.push({
          x: obj.x + Math.sin(yaw) * localZ,
          z: obj.z + Math.cos(yaw) * localZ,
          mask: mask
        });
      }
    }
    return tiles;
  }

  function view() {
    var book = palette();
    var objects = edit().objects();
    var home = edit().meta();
    var blocks = [];
    var i;
    if (home && home.origin && home.blocks && home.blocks.length) {
      blocks = home.blocks;
    } else {
      for (i = 0; i < objects.length; i++) {
        var obj = objects[i];
        if (book.isRoad(obj.type)) continue;
        if (obj.type === 'mission' || obj.type === 'car' || obj.type === 'ped' || obj.type === 'cop' || obj.type === 'gang') continue;
        blocks.push({
          x: obj.x,
          z: obj.z,
          w: 12 * obj.sx,
          d: 12 * obj.sz,
          color: hex(obj.color),
          district: obj.district || 'neighborhood'
        });
      }
    }
    var box = (home && home.bounds) ? home.bounds : book.bounds();
    var labels;
    if (home && home.origin && home.labels && home.labels.length) labels = home.labels;
    else labels = [{ name: 'Your city', x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 }];
    return {
      bounds: box,
      blocks: blocks,
      roads: roadNodes(objects, book),
      labels: labels
    };
  }

  function jobOf(obj) {
    if (!obj) return null;
    if (obj.job != null && obj.job !== '') {
      var n = +obj.job;
      if (isFinite(n)) return n;
    }
    if (typeof obj.missionId === 'string' && obj.missionId.indexOf('mission-') === 0) {
      var m = +obj.missionId.slice(8);
      if (isFinite(m)) return m;
    }
    return null;
  }

  function citySpot(ix, iz, along, walkway) {
    return {
      x: 18 + (ix + 0.5) * 34 + (along || 0),
      z: -68 + iz * 34 + (walkway ? 8.1 : 3.15)
    };
  }

  function originAnchors() {
    var pizza = citySpot(4, 3, 0, true);
    var taxi = citySpot(5, 5, -6, false);
    var dealer = citySpot(5, 5, 6, false);
    var chop = citySpot(7, 3, 0, false);
    var beach = citySpot(1, 5, 0, true);
    var loft = citySpot(5, 6, 0, true);
    var crew = citySpot(3, 1, -6, true);
    return [
      { id: 'pizza', x: pizza.x, z: pizza.z },
      { id: 'taxi', x: taxi.x, z: taxi.z },
      { id: 'dealer', x: dealer.x, z: dealer.z },
      { id: 'chop', x: chop.x, z: chop.z },
      { id: 'beachhouse', x: beach.x, z: beach.z },
      { id: 'loft', x: loft.x, z: loft.z },
      { id: 'crew', x: crew.x, z: crew.z }
    ];
  }

  function tagCityRoles(objects) {
    var anchors = originAnchors();
    var used = {};
    var a;
    var i;
    for (a = 0; a < anchors.length; a++) {
      var best = -1;
      var bestD = 28 * 28;
      for (i = 0; i < objects.length; i++) {
        if (used[i] || objects[i].role) continue;
        var t = objects[i].type;
        if (t === 'straight' || t === 'corner' || t === 't' || t === 'cross' || t === 'car' || t === 'ped' || t === 'cop' || t === 'gang' || t === 'mission' || t === 'tree' || t === 'lamp' || t === 'water' || t === 'bench') continue;
        var dx = objects[i].x - anchors[a].x;
        var dz = objects[i].z - anchors[a].z;
        var d = dx * dx + dz * dz;
        if (d < bestD) { bestD = d; best = i; }
      }
      if (best >= 0) {
        objects[best].role = anchors[a].id;
        used[best] = 1;
      }
    }
  }

  function originalPack(list) {
    var OX = 18;
    var OZ = -68;
    var CELL = 34;
    var VERT = ['Ocean Ave', 'Boardwalk', 'Grove St', 'Palm Ave', 'Market St', 'Lumen St', 'Main St', 'Dock St', 'Industrial Rd', 'Harbor Ave'];
    var HORIZ = ['Pier St', 'Grove St', 'Cedar St', 'Union St', 'Strip Blvd', 'Center Ave', 'Downtown Ave', 'Ridge Rd', 'Scenic Dr', 'North Rd'];
    var LABEL = {
      beach: 'Beach', hills: 'Hills', harbor: 'Harbor', industrial: 'Industrial',
      downtown: 'Downtown', strip: 'The Strip', grove: 'Grove Street', neighborhood: 'Neighborhood'
    };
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
    var blocks = [];
    var iz;
    var ix;
    var span = CELL - 12 - 0.3;
    for (iz = 0; iz < 9; iz++) {
      for (ix = 0; ix < 9; ix++) {
        blocks.push({
          x: OX + (ix + 0.5) * CELL,
          z: OZ + (iz + 0.5) * CELL,
          w: span,
          d: span,
          district: districtOf(ix, iz)
        });
      }
    }
    var groups = {};
    for (ix = 0; ix < blocks.length; ix++) {
      var name = blocks[ix].district;
      if (!groups[name]) groups[name] = { x: 0, z: 0, n: 0 };
      groups[name].x += blocks[ix].x;
      groups[name].z += blocks[ix].z;
      groups[name].n += 1;
    }
    var labels = [];
    var key;
    for (key in groups) {
      if (!groups.hasOwnProperty(key)) continue;
      labels.push({ x: groups[key].x / groups[key].n, z: groups[key].z / groups[key].n, name: LABEL[key] || key });
    }
    var vertical = [];
    var horizontal = [];
    for (ix = 0; ix <= 9; ix++) vertical.push({ x: OX + ix * CELL, name: VERT[ix] });
    for (iz = 0; iz <= 9; iz++) horizontal.push({ z: OZ + iz * CELL, name: HORIZ[iz] });
    return {
      objects: list,
      bounds: { minX: 8, maxX: 334, minZ: -78, maxZ: 248 },
      blocks: blocks,
      labels: labels,
      streets: { vertical: vertical, horizontal: horizontal }
    };
  }

  function layout(asMain) {
    var book = palette();
    var objects = edit().objects();
    var home = edit().meta();
    var missions = [];
    var extras = [];
    var gangs = [];
    var garage = null;
    var gun = null;
    var safe = null;
    var services = [];
    var seen = {};
    var i;
    for (i = 0; i < objects.length; i++) {
      var obj = objects[i];
      var door = obj.kind ? { x: obj.x, z: obj.z } : book.front(obj, 7);
      if (obj.type === 'mission') {
        var job = home && home.origin ? jobOf(obj) : null;
        if (job != null && job >= 0 && job < 9) {
          while (missions.length <= job) missions.push(null);
          if (!missions[job]) missions[job] = { x: obj.x, z: obj.z, job: job };
        } else extras.push({ x: obj.x, z: obj.z });
      }
      if (obj.type === 'gang') gangs.push({ x: obj.x, z: obj.z });
      if (obj.type === 'garage' && !garage) garage = door;
      if (obj.type === 'gun' && !gun) gun = door;
      if (obj.type === 'safehouse' && !safe) safe = door;
      var role = obj.role || (obj.type === 'garage' ? 'garage' : (obj.type === 'gun' ? 'guns' : ''));
      if (role && !seen[role]) {
        seen[role] = 1;
        services.push({ id: role, x: door.x, z: door.z, label: role });
      }
    }
    var removed = {};
    if (home && home.origin) {
      while (missions.length < 9) missions.push(null);
      for (i = 0; i < 9; i++) if (!missions[i]) removed[i] = true;
      for (i = 0; i < extras.length; i++) missions.push(extras[i]);
      var anchors = originAnchors();
      for (i = 0; i < anchors.length; i++) {
        if (!seen[anchors[i].id]) services.push({ id: anchors[i].id, x: anchors[i].x, z: anchors[i].z, label: anchors[i].id });
      }
    } else {
      missions = extras;
    }
    return {
      main: !!asMain,
      roam: true,
      origin: !!(home && home.origin),
      missions: missions,
      removed: removed,
      gangs: gangs,
      garage: garage,
      gunshop: gun,
      safehouse: safe,
      services: services
    };
  }

  function stations() {
    var book = palette();
    var objects = edit().objects();
    var list = [];
    var i;
    for (i = 0; i < objects.length; i++) {
      var obj = objects[i];
      var p = book.front(obj, 6.2);
      if (obj.type === 'bike') {
        list.push({ kind: 'paint', label: 'Paint the bike', x: p.x, z: p.z });
        list.push({ kind: 'rims', label: 'New rims', x: p.x + 1.7, z: p.z });
        list.push({ kind: 'turbo', label: 'Turbo', x: p.x - 1.7, z: p.z });
        list.push({ kind: 'neon', label: 'Underglow', x: p.x, z: p.z + 1.7 });
      } else if (obj.type === 'grocery') {
        list.push({ kind: 'snack', label: 'Snack', x: p.x, z: p.z });
        list.push({ kind: 'meds', label: 'Meds', x: p.x + 1.7, z: p.z });
        list.push({ kind: 'drink', label: 'Drink', x: p.x - 1.7, z: p.z });
      } else if (obj.type === 'laundry') list.push({ kind: 'laundry', label: 'Laundry', x: p.x, z: p.z });
      else if (obj.type === 'clothes') list.push({ kind: 'clothes', label: 'Clothes $75', x: p.x, z: p.z });
      else if (obj.type === 'diner') list.push({ kind: 'diner', label: 'Diner', x: p.x, z: p.z });
      else if (obj.type === 'safehouse') list.push({ kind: 'rest', label: 'Rest and save', x: p.x, z: p.z });
    }
    return list;
  }

  function icons() {
    var objects = edit().objects();
    var list = [];
    var i;
    for (i = 0; i < objects.length; i++) {
      var obj = objects[i];
      var kind = obj.type === 'safehouse' ? 'safe' : obj.type;
      if (kind === 'mission') list.push({ kind: 'mission', x: obj.x, z: obj.z });
      else if (kind === 'bike' || kind === 'grocery' || kind === 'gun' || kind === 'laundry' || kind === 'clothes' || kind === 'diner' || kind === 'safe' || kind === 'garage') {
        list.push({ kind: kind, x: obj.x, z: obj.z });
      }
    }
    return list;
  }

  function spawnPoint() {
    var book = palette();
    var objects = edit().objects();
    var i;
    for (i = 0; i < objects.length; i++) {
      if (objects[i].type !== 'safehouse') continue;
      var p = book.front(objects[i], 14);
      return { x: p.x, z: p.z, yaw: objects[i].rot * Math.PI / 2 };
    }
    var box = book.bounds();
    return { x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2, yaw: 0 };
  }

  function copPoints() {
    var objects = edit().objects();
    var list = [];
    var i;
    for (i = 0; i < objects.length; i++) {
      if (objects[i].type === 'cop') list.push({ x: objects[i].x, z: objects[i].z });
    }
    return list;
  }

  function clearWalkers() {
    var i;
    for (i = 0; i < walkers.length; i++) {
      if (walkers[i].mesh.parent) walkers[i].mesh.parent.remove(walkers[i].mesh);
    }
    walkers = [];
  }

  function syncActors() {
    clearWalkers();
    if (!window.CityLife || !window.CityLife.spawnParked) return;
    var objects = edit().objects();
    var i;
    if (root) {
      for (i = 0; i < root.children.length; i++) {
        if (root.children[i].userData && root.children[i].userData.actor) root.children[i].visible = false;
      }
    }
    for (i = 0; i < objects.length; i++) {
      var obj = objects[i];
      if (obj.type === 'car') {
        if ((obj.sy || 1) > 3.5) continue;
        window.CityLife.spawnParked(obj.car || 'junk', obj.color, obj.x, obj.z, (obj.rot || 0) * Math.PI / 2);
      }
      if (obj.type === 'ped' && walkers.length < 48) {
        var mesh = new T.Mesh(new T.BoxGeometry(0.6, 1.6, 0.6), new T.MeshLambertMaterial({ color: obj.color }));
        mesh.userData.ownMat = 1;
        mesh.position.set(obj.x, 0.8, obj.z);
        root.add(mesh);
        walkers.push({ mesh: mesh, x: obj.x, z: obj.z, t: i });
      }
    }
  }

  function tick(dt) {
    var i;
    for (i = 0; i < walkers.length; i++) {
      var w = walkers[i];
      w.t += dt;
      w.mesh.position.x = w.x + Math.sin(w.t * 0.7) * 4;
    }
  }

  function boot(nextScene, nextCamera) {
    scene = nextScene;
    root = new T.Group();
    root.visible = false;
    scene.add(root);
    cameraMod().boot(nextCamera);
    edit().boot(onEdit);
    var home = edit().meta();
    if (home && home.bounds) palette().useCity(home.bounds);
    rebuild();
    buildUi();
  }

  function applySpace() {
    var home = edit().meta();
    if (home && home.bounds) palette().useCity(home.bounds);
    else palette().useBlank();
  }

  window.CityMaker = {
    boot: boot,
    savedIsMain: function () { return edit().savedIsMain(); },
    hasSave: function () { return edit().hasSave(); },
    isSaved: function () { return edit().isSaved(); },
    beginEdit: function (mode) {
      editing = true;
      shown = true;
      root.visible = true;
      clearWalkers();
      if (mode === 'blank') {
        palette().useBlank();
        edit().clearMap();
      } else if (mode === 'original' && typeof window.MapMakerOriginal === 'function') {
        var pack = originalPack(window.MapMakerOriginal());
        palette().useCity(pack.bounds);
        edit().loadPack(pack);
        tagCityRoles(edit().objects());
      } else {
        edit().reload();
        applySpace();
      }
      cameraMod().begin(edit().cameraHome());
      setNote(mode === 'original'
        ? 'Original city. Esc frees the cursor. Save replaces your one custom map.'
        : 'Fly with WASD. Esc frees the cursor. Click places. Right-click deletes.');
      rebuild();
    },
    abandon: function () {
      if (edit().isSaved()) return;
      edit().reload();
      applySpace();
      if (root) rebuild();
    },
    endEdit: function () {
      editing = false;
      cameraMod().end();
    },
    step: step,
    tick: tick,
    focus: function () { return cameraMod().focus(); },
    isEditing: function () { return editing; },
    isCustom: function () { return shown; },
    isMain: function () { return edit().isMain(); },
    show: function (on) {
      shown = !!on;
      if (root) root.visible = shown;
    },
    setMain: function (on) { edit().setMain(on); },
    save: function () { edit().save(); },
    revision: function () { return rev; },
    colliders: function () { return colliders; },
    stations: stations,
    icons: icons,
    view: view,
    layout: layout,
    playBounds: function () { return palette().bounds(); },
    spawnPoint: spawnPoint,
    copPoints: copPoints,
    syncActors: syncActors,
    streetAt: function (x, z) {
      var home = edit().meta();
      if (!home || !home.streets) return '';
      var best = '';
      var bestD = 1e9;
      var i;
      var d;
      var streets = home.streets;
      if (streets.vertical) {
        for (i = 0; i < streets.vertical.length; i++) {
          d = Math.abs(x - streets.vertical[i].x);
          if (d < bestD) { bestD = d; best = streets.vertical[i].name; }
        }
      }
      if (streets.horizontal) {
        for (i = 0; i < streets.horizontal.length; i++) {
          d = Math.abs(z - streets.horizontal[i].z);
          if (d < bestD) { bestD = d; best = streets.horizontal[i].name; }
        }
      }
      return best;
    },
    placeType: function (type, x, z) { return edit().place(type, x, z); },
    state: function () {
      return {
        count: edit().objects().length,
        main: edit().isMain(),
        editing: editing,
        selected: edit().selected(),
        objects: edit().objects()
      };
    }
  };
})();
