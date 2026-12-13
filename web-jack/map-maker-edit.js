/*
 * Select, recolor, resize, undo, and the one custom-map save slot.
 * Contract: window.MapMakerEdit
 * The slot key is crimeCityCustomMap and is not the story save.
 * boot(listener), objects, selected, select, place, remove,
 * color, size, height, turn, moveTo, undo, redo, save, setMain, isMain, savedIsMain
 * clearMap, loadPack, reload, hasSave, isSaved, meta, cameraHome
 */
(function () {
  'use strict';

  var KEY = 'crimeCityCustomMap';
  var objects = [];
  var nextId = 1;
  var selected = 0;
  var undo = [];
  var redo = [];
  var main = false;
  var meta = null;
  var dirty = false;
  var listener = null;
  var COLORS = null;

  function emit(note, dirty) {
    if (listener) listener(note, dirty);
  }

  function palette() { return window.MapMakerPalette; }

  function snapshot() {
    undo.push(JSON.stringify(objects));
    if (undo.length > 30) undo.shift();
    redo = [];
    dirty = true;
  }

  function reindex() {
    nextId = 1;
    var i;
    for (i = 0; i < objects.length; i++) if (objects[i].id >= nextId) nextId = objects[i].id + 1;
  }

  function copy(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function find(id) {
    var i;
    for (i = 0; i < objects.length; i++) if (objects[i].id === id) return objects[i];
    return null;
  }

  function write() {
    try {
      var payload = { v: meta ? 2 : 1, active: !!main, objects: objects };
      if (meta) payload.meta = meta;
      localStorage.setItem(KEY, JSON.stringify(payload));
    } catch (err) {}
    dirty = false;
  }

  function readSlot() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !data.objects) return null;
      return data;
    } catch (err) { return null; }
  }

  function applySlot(data) {
    objects = data && data.objects ? data.objects : [];
    main = !!(data && data.active);
    meta = data && data.meta ? data.meta : null;
    selected = 0;
    undo = [];
    redo = [];
    reindex();
    dirty = false;
  }

  function load() {
    var data = readSlot();
    if (data) applySlot(data);
  }

  function place(type, x, z) {
    var book = palette();
    if (!book) return null;
    if (objects.length >= book.cap) {
      emit('This map is full. Delete something to add more.', false);
      return null;
    }
    var spot = book.snap(type, x, z);
    snapshot();
    if (book.isRoad(type)) {
      var i;
      for (i = objects.length - 1; i >= 0; i--) {
        if (!book.isRoad(objects[i].type)) continue;
        if (Math.abs(objects[i].x - spot.x) < 1 && Math.abs(objects[i].z - spot.z) < 1) objects.splice(i, 1);
      }
    }
    var obj = book.blank(type, spot.x, spot.z, nextId);
    nextId += 1;
    objects.push(obj);
    selected = obj.id;
    emit((book.names[type] || type) + ' placed', true);
    return obj;
  }

  function remove(id) {
    if (!id) {
      emit('Select something first', false);
      return;
    }
    var i;
    for (i = 0; i < objects.length; i++) {
      if (objects[i].id !== id) continue;
      var note = (objects[i].job != null || typeof objects[i].missionId === 'string') ? 'That job was taken off this map.' : 'Deleted';
      snapshot();
      objects.splice(i, 1);
      if (selected === id) selected = 0;
      emit(note, true);
      return;
    }
  }

  function mutate(fn, note) {
    var obj = find(selected);
    if (!obj) {
      emit('Select something first', false);
      return;
    }
    snapshot();
    fn(obj);
    emit(note, true);
  }

  window.MapMakerEdit = {
    boot: function (fn) {
      listener = fn;
      COLORS = palette() ? palette().colors : [];
      load();
    },
    objects: function () { return objects; },
    selected: function () { return selected; },
    select: function (id) {
      selected = id || 0;
      var obj = find(selected);
      var book = palette();
      emit(obj && book ? 'Selected ' + (book.names[obj.type] || obj.type) : '', false);
    },
    place: place,
    remove: remove,
    color: function () {
      mutate(function (obj) {
        var i;
        var at = 0;
        for (i = 0; i < COLORS.length; i++) if (COLORS[i] === obj.color) at = i;
        obj.color = COLORS[(at + 1) % COLORS.length];
      }, 'Color changed');
    },
    size: function () {
      mutate(function (obj) {
        obj.sx = Math.min(2.4, Math.round((obj.sx + 0.2) * 10) / 10);
        obj.sz = obj.sx;
        if (obj.sx > 2.35) { obj.sx = 0.6; obj.sz = 0.6; }
      }, 'Size changed');
    },
    height: function () {
      mutate(function (obj) {
        obj.sy = Math.min(3, Math.round((obj.sy + 0.25) * 100) / 100);
        if (obj.sy > 2.9) obj.sy = 0.5;
      }, 'Height changed');
    },
    turn: function () {
      mutate(function (obj) { obj.rot = (obj.rot + 1) % 4; }, 'Turned');
    },
    moveTo: function (x, z) {
      var obj = find(selected);
      if (!obj) {
        emit('Select something first', false);
        return;
      }
      var book = palette();
      var spot = book ? book.snap(obj.type, x, z) : { x: x, z: z };
      snapshot();
      obj.x = spot.x;
      obj.z = spot.z;
      emit('Moved', true);
    },
    undo: function () {
      if (!undo.length) return;
      redo.push(JSON.stringify(objects));
      var raw = undo.pop();
      objects = JSON.parse(raw);
      reindex();
      selected = 0;
      dirty = true;
      emit('Undone', true);
    },
    redo: function () {
      if (!redo.length) return;
      undo.push(JSON.stringify(objects));
      objects = JSON.parse(redo.pop());
      reindex();
      selected = 0;
      dirty = true;
      emit('Redone', true);
    },
    clearMap: function () {
      objects = [];
      meta = null;
      selected = 0;
      undo = [];
      redo = [];
      nextId = 1;
      dirty = true;
      emit('Blank map', true);
    },
    loadPack: function (pack) {
      objects = copy(pack && pack.objects ? pack.objects : []);
      meta = {
        origin: true,
        bounds: pack.bounds,
        blocks: pack.blocks || [],
        labels: pack.labels || [],
        streets: pack.streets || null
      };
      selected = 0;
      undo = [];
      redo = [];
      reindex();
      dirty = true;
      emit('Original city loaded', true);
    },
    reload: function () {
      objects = [];
      meta = null;
      main = false;
      applySlot(readSlot());
    },
    hasSave: function () {
      var data = readSlot();
      return !!(data && data.objects && data.objects.length);
    },
    isSaved: function () { return !dirty; },
    meta: function () { return meta; },
    cameraHome: function () {
      if (meta && meta.bounds) {
        return {
          x: (meta.bounds.minX + meta.bounds.maxX) / 2,
          z: (meta.bounds.minZ + meta.bounds.maxZ) / 2,
          y: 72,
          yaw: 0.25
        };
      }
      if (!objects.length) return null;
      var ax = 0;
      var az = 0;
      var i;
      for (i = 0; i < objects.length; i++) { ax += objects[i].x; az += objects[i].z; }
      return { x: ax / objects.length, z: az / objects.length, y: 36, yaw: Math.PI };
    },
    save: function () {
      write();
      emit('Saved', false);
    },
    setMain: function (on) {
      main = !!on;
      write();
    },
    isMain: function () { return main; },
    savedIsMain: function () { return !!(main && objects.length); }
  };
})();
