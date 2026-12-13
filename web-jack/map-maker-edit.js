/*
 * Select, recolor, resize, undo, and the one custom-map save slot.
 * Contract: window.MapMakerEdit
 * The slot key is crimeCityCustomMap and is not the story save.
 * boot(listener), objects, selected, select, place, remove,
 * color, size, height, turn, undo, redo, save, setMain, isMain, savedIsMain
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
  }

  function find(id) {
    var i;
    for (i = 0; i < objects.length; i++) if (objects[i].id === id) return objects[i];
    return null;
  }

  function write() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ v: 1, active: !!main, objects: objects }));
    } catch (err) {}
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      if (!data || !data.objects) return;
      objects = data.objects;
      main = !!data.active;
      var i;
      nextId = 1;
      for (i = 0; i < objects.length; i++) if (objects[i].id >= nextId) nextId = objects[i].id + 1;
    } catch (err) {}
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
      snapshot();
      objects.splice(i, 1);
      if (selected === id) selected = 0;
      emit('Deleted', true);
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
    undo: function () {
      if (!undo.length) return;
      redo.push(JSON.stringify(objects));
      var raw = undo.pop();
      objects = JSON.parse(raw);
      nextId = 1;
      var i;
      for (i = 0; i < objects.length; i++) if (objects[i].id >= nextId) nextId = objects[i].id + 1;
      selected = 0;
      emit('Undone', true);
    },
    redo: function () {
      if (!redo.length) return;
      undo.push(JSON.stringify(objects));
      objects = JSON.parse(redo.pop());
      nextId = 1;
      var i;
      for (i = 0; i < objects.length; i++) if (objects[i].id >= nextId) nextId = objects[i].id + 1;
      selected = 0;
      emit('Redone', true);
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
