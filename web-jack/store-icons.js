/*
 * Store blips for the heading-up minimap and the north-up pause map.
 * Classic script. No imports. Public API: window.StoreIcons
 *
 * Six stores. Each fill color is used by that store only:
 *   gun      Gun store       #e23b3b   glyph pistol
 *   corner   Corner store    #3ddc6a   glyph bag
 *   liquor   Liquor store    #c084fc   glyph bottle
 *   gas      Gas station     #f5c518   glyph pump
 *   bank     Bank            #5b9dff   glyph columns
 *   jewelry  Jewelry store   #5eead4   glyph diamond
 *
 * A descriptor is
 *   { id, label, color, ink, mark, glyph, size, stroke, labelOn, view }
 *   color   blip fill
 *   ink     outline, the same dark edge as the other map blips
 *   mark    inner glyph
 *   glyph   silhouette name: pistol, bag, bottle, pump, columns, diamond
 *   size    blip radius in the same units as CityMap's icon drawing
 *   stroke  outline width in pixels
 *   labelOn true when the map should print label under the blip
 *   view    'minimap' or 'pause-map'
 *
 * Lists come back in legend order: gun, corner, liquor, gas, bank, jewelry.
 * Every call returns new objects. The tables in this file stay fixed.
 *
 * kinds()
 *   The six ids, in legend order.
 *
 * minimap()
 *   The six minimap descriptors. size 7, stroke 1.5, labelOn false.
 *   The radar is too small for store names.
 *
 * pauseMap()
 *   The six pause-map descriptors. Same ids, labels, colors, and glyphs.
 *   size 14, stroke 2, labelOn true, view 'pause-map'.
 *
 * icon(id, view)
 *   One descriptor. view is 'minimap' or 'pause-map'.
 *   Returns null when id or view is unknown.
 *
 * gpsTarget(x, z, id)
 *   A GPS pin for that store. x and z are world coordinates,
 *   the same axes as CityMap (x east, z north).
 *   Returns { x, z, id, label, color, glyph }.
 *   Returns null when id is unknown or x or z is not a finite number.
 *   Does not move the CityMap waypoint. The caller passes x and z onward.
 */
(function () {
  'use strict';

  var INK = '#12161c';
  var MARK = '#f4f1ea';
  var STORES = [
    { id: 'gun', label: 'Gun store', color: '#e23b3b', glyph: 'pistol' },
    { id: 'corner', label: 'Corner store', color: '#3ddc6a', glyph: 'bag' },
    { id: 'liquor', label: 'Liquor store', color: '#c084fc', glyph: 'bottle' },
    { id: 'gas', label: 'Gas station', color: '#f5c518', glyph: 'pump' },
    { id: 'bank', label: 'Bank', color: '#5b9dff', glyph: 'columns' },
    { id: 'jewelry', label: 'Jewelry store', color: '#5eead4', glyph: 'diamond' }
  ];
  var VIEWS = {
    minimap: { size: 7, stroke: 1.5, labelOn: false },
    'pause-map': { size: 14, stroke: 2, labelOn: true }
  };

  function find(id) {
    var i;
    for (i = 0; i < STORES.length; i++) {
      if (STORES[i].id === id) return STORES[i];
    }
    return null;
  }

  function finite(n) {
    return typeof n === 'number' && n === n && n !== Infinity && n !== -Infinity;
  }

  function describe(store, viewName) {
    var view = VIEWS[viewName];
    return {
      id: store.id,
      label: store.label,
      color: store.color,
      ink: INK,
      mark: MARK,
      glyph: store.glyph,
      size: view.size,
      stroke: view.stroke,
      labelOn: view.labelOn,
      view: viewName
    };
  }

  function list(viewName) {
    var out = [];
    var i;
    for (i = 0; i < STORES.length; i++) out.push(describe(STORES[i], viewName));
    return out;
  }

  function kinds() {
    var out = [];
    var i;
    for (i = 0; i < STORES.length; i++) out.push(STORES[i].id);
    return out;
  }

  function icon(id, viewName) {
    var store = find(id);
    if (!store || !VIEWS[viewName]) return null;
    return describe(store, viewName);
  }

  function gpsTarget(x, z, id) {
    var store = find(id);
    if (!store || !finite(x) || !finite(z)) return null;
    return {
      x: x,
      z: z,
      id: store.id,
      label: store.label,
      color: store.color,
      glyph: store.glyph
    };
  }

  window.StoreIcons = {
    kinds: kinds,
    minimap: function () { return list('minimap'); },
    pauseMap: function () { return list('pause-map'); },
    icon: icon,
    gpsTarget: gpsTarget
  };
})();
