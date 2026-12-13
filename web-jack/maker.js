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
    });
  }

  function highlight() {
    var selected = edit().selected();
    root.traverse(function (node) {
      if (!node.material || !node.material.emissive || !node.parent || !node.parent.userData) return;
      if (!node.parent.userData.oid) return;
      var on = node.parent.userData.oid === selected;
      node.material.emissive.setHex(on ? 0x553300 : 0x000000);
      if (on) node.material.emissiveIntensity = 0.35;
    });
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
    var origin = book.origin;
    var span = origin.cell * origin.grid;
    var ground = new T.Mesh(
      new T.PlaneGeometry(span + 48, span + 48),
      new T.MeshLambertMaterial({ color: 0x6b8f5a })
    );
    ground.userData.ownMat = 1;
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(origin.x + span / 2, 0, origin.z + span / 2);
    ground.userData.ground = 1;
    root.add(ground);
    var objects = edit().objects();
    for (i = 0; i < objects.length; i++) book.build(objects[i], root, colliders);
    ghost = new T.Mesh(
      new T.BoxGeometry(2, 2, 2),
      new T.MeshBasicMaterial({ color: 0xffffff, wireframe: true })
    );
    ghost.userData.ownMat = 1;
    ghost.raycast = function () {};
    root.add(ghost);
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

  function view() {
    var book = palette();
    var objects = edit().objects();
    var blocks = [];
    var roads = [];
    var i;
    for (i = 0; i < objects.length; i++) {
      var obj = objects[i];
      if (book.isRoad(obj.type)) roads.push({ x: obj.x, z: obj.z, mask: book.maskOf(obj) });
      else if (obj.type !== 'mission' && obj.type !== 'car' && obj.type !== 'ped' && obj.type !== 'cop' && obj.type !== 'gang') {
        blocks.push({
          x: obj.x,
          z: obj.z,
          w: 12 * obj.sx,
          d: 12 * obj.sz,
          color: hex(obj.color),
          district: 'neighborhood'
        });
      }
    }
    var box = book.bounds();
    return {
      bounds: box,
      blocks: blocks,
      roads: roads,
      labels: [{ name: 'Your city', x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 }]
    };
  }

  function layout(asMain) {
    var book = palette();
    var objects = edit().objects();
    var missions = [];
    var gangs = [];
    var garage = null;
    var gun = null;
    var safe = null;
    var i;
    for (i = 0; i < objects.length; i++) {
      var obj = objects[i];
      var door = book.front(obj, 7);
      if (obj.type === 'mission') missions.push({ x: obj.x, z: obj.z });
      if (obj.type === 'gang') gangs.push({ x: obj.x, z: obj.z });
      if (obj.type === 'garage' && !garage) garage = door;
      if (obj.type === 'gun' && !gun) gun = door;
      if (obj.type === 'safehouse' && !safe) safe = door;
    }
    return {
      main: !!asMain,
      roam: true,
      missions: missions,
      gangs: gangs,
      garage: garage,
      gunshop: gun,
      safehouse: safe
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
    var kinds = ['junk', 'van', 'truck', 'lowrider', 'sports'];
    var objects = edit().objects();
    var n = 0;
    var i;
    for (i = 0; i < objects.length; i++) {
      var obj = objects[i];
      if (obj.type === 'car') {
        window.CityLife.spawnParked(kinds[n % kinds.length], obj.color, obj.x, obj.z, obj.rot * Math.PI / 2);
        n += 1;
      }
      if (obj.type === 'ped') {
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
    rebuild();
    buildUi();
  }

  window.CityMaker = {
    boot: boot,
    savedIsMain: function () { return edit().savedIsMain(); },
    beginEdit: function () {
      editing = true;
      shown = true;
      root.visible = true;
      clearWalkers();
      cameraMod().begin();
      setNote('Fly with WASD. Click places. Right-click deletes.');
      rebuild();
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
