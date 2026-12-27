/*
 * GTA-style HUD and weapon wheel for Crime City.
 * Classic script. No imports. Builds its own overlay and does not draw a game title.
 *
 * Public API: window.GtaHud
 *
 * Layout:
 *   wanted stars          top left (five stars, the Crime City wanted cap)
 *   weapon icon, name, ammo   directly under the stars
 *   money                 top right
 *   round heading-up minimap   bottom left (the map rotates, the player arrow stays up)
 *   health bar            directly above the minimap
 *   armor bar             directly above the health bar, only while armor is present
 *
 * Weapon wheel, clockwise from the top:
 *   pistol, smg, shotgun, rifle, sniper, heavy, melee, throwables
 *   Semi-transparent grey wedges, white silhouettes, one highlighted wedge,
 *   and a dark center with that weapon's name and ammo.
 *   slowMo() stays true the whole time the wheel is open.
 *
 * mount(parent)     Insert the overlay into parent, or document.body. Returns the root.
 * unmount()         Remove the overlay and stop drawing.
 * show() / hide()   Show or hide the whole HUD. hide() also closes the wheel.
 * set(state)        Update the readout. Omitted fields keep their last value. Returns state().
 *                   wanted     0..5
 *                   money      cash amount
 *                   health     0..1, or { value, max } / { current, max } / { hp, max }.
 *                              A number above 1 also needs healthMax.
 *                   armor      Same shapes as health. The bar is hidden at 0.
 *                              Pass null to clear it.
 *                   weapon     A name string, or { name, ammo, reserve, slot, owned }.
 *                              slot is a category id. ammo null means no count (melee).
 *                   slots      An array, or an object keyed by category id, of
 *                              { id, name, ammo, reserve, owned }.
 *                   x, z       Player position for the minimap. px and pz are aliases.
 *                   yaw        Heading in radians. CityMap.drawRadar turns the
 *                              sheet with this value so forward stays up.
 *                   icons      Optional CityMap blips: { kind, x, z, name, pulse }.
 *                   route      Optional path points: { x, z }.
 * draw(now)         Paint one frame. The overlay also paints itself after mount.
 * openWheel()       Open the wheel, highlight the equipped category, set the slow-mo flag.
 * closeWheel()      Close the wheel and clear the slow-mo flag.
 * toggleWheel()     Open or close. Returns true while the wheel is open.
 * point(x, y)       Client coordinates. Highlights the wedge in that direction.
 * highlight(id)     Highlight a category by id. Returns the wedge index.
 * confirm()         Return a copy of the highlighted category, close the wheel,
 *                   clear the slow-mo flag, and call the onSelect handler.
 * onSelect(fn)      Register the confirm handler. Pass null to clear it.
 * slowMo()          The slow-mo flag: true while the wheel is open, otherwise false.
 *                   The game loop should scale its frame dt while this is true.
 *                   The flag is also root[data-slowmo="true"] and state().slowMo.
 * wheelOpen()       True while the wheel is open.
 * categories()      The eight category ids, clockwise from the top.
 * state()           { wanted, money, health, armor, weapon, yaw, x, z,
 *                     slowMo, wheelOpen, slot, slots }
 */
(function () {
  'use strict';

  var SLOT_IDS = ['pistol', 'smg', 'shotgun', 'rifle', 'sniper', 'heavy', 'melee', 'throwables'];
  var SLOT_LABEL = {
    pistol: 'Pistol',
    smg: 'SMG',
    shotgun: 'Shotgun',
    rifle: 'Rifle',
    sniper: 'Sniper',
    heavy: 'Heavy',
    melee: 'Melee',
    throwables: 'Throwables'
  };
  var STARS = 5;

  var root = null;
  var wantedEl = null;
  var weaponCanvas = null;
  var weaponNameEl = null;
  var weaponAmmoEl = null;
  var moneyEl = null;
  var armorEl = null;
  var armorFill = null;
  var healthEl = null;
  var healthFill = null;
  var mapCanvas = null;
  var wheelEl = null;
  var wheelCanvas = null;
  var styleEl = null;
  var looping = false;
  var selectFn = null;
  var pressing = false;

  var hud = {
    wanted: 0,
    money: 0,
    health: 1,
    armor: 0,
    weapon: { name: 'Fists', ammo: null, reserve: null, slot: 'melee' },
    x: 0,
    z: 0,
    yaw: 0,
    icons: [],
    route: []
  };
  var wheel = { open: false, index: 6 };
  var slots = blankSlots();

  function blankSlots() {
    var list = [];
    var i;
    for (i = 0; i < SLOT_IDS.length; i++) {
      var id = SLOT_IDS[i];
      list.push({
        id: id,
        name: SLOT_LABEL[id],
        ammo: id === 'melee' ? null : 0,
        reserve: id === 'melee' ? null : 0,
        owned: id === 'melee'
      });
    }
    return list;
  }

  function canonicalSlot(id) {
    if (id == null) return '';
    var key = String(id).toLowerCase();
    if (key === 'pistols' || key === 'handgun') return 'pistol';
    if (key === 'smgs' || key === 'submachine') return 'smg';
    if (key === 'shotguns') return 'shotgun';
    if (key === 'rifles' || key === 'assault') return 'rifle';
    if (key === 'snipers' || key === 'marksman') return 'sniper';
    if (key === 'heavyweapons' || key === 'rpg' || key === 'launcher') return 'heavy';
    if (key === 'fist' || key === 'fists' || key === 'bat' || key === 'knife') return 'melee';
    if (key === 'throwable' || key === 'grenade' || key === 'grenades' || key === 'explosives') return 'throwables';
    return key;
  }

  function slotIndex(id) {
    var key = canonicalSlot(id);
    var i;
    for (i = 0; i < SLOT_IDS.length; i++) if (SLOT_IDS[i] === key) return i;
    return -1;
  }

  function iconId(id) {
    var i = slotIndex(id);
    return i >= 0 ? SLOT_IDS[i] : 'melee';
  }

  function clamp(n, lo, hi) {
    if (n < lo) return lo;
    if (n > hi) return hi;
    return n;
  }

  function readRatio(value, max) {
    var v;
    var m;
    if (value && typeof value === 'object') {
      if (value.value != null) v = Number(value.value);
      else if (value.current != null) v = Number(value.current);
      else if (value.hp != null) v = Number(value.hp);
      else v = 0;
      if (value.max != null) m = Number(value.max);
      else m = max != null ? Number(max) : 1;
    } else {
      v = Number(value);
      if (isNaN(v)) v = 0;
      if (max != null) m = Number(max);
      else if (v > 1) m = 100;
      else m = 1;
    }
    if (!m) return 0;
    return clamp(v / m, 0, 1);
  }

  function formatMoney(n) {
    var v = Math.round(Number(n) || 0);
    var sign = v < 0 ? '-' : '';
    var digits = String(Math.abs(v));
    var parts = [];
    while (digits.length > 3) {
      parts.unshift(digits.slice(-3));
      digits = digits.slice(0, -3);
    }
    parts.unshift(digits);
    return sign + '$' + parts.join(',');
  }

  function formatAmmo(ammo, reserve) {
    if (ammo == null) return '';
    if (reserve == null) return String(ammo);
    return ammo + ' / ' + reserve;
  }

  function copySlot(slot) {
    return {
      id: slot.id,
      name: slot.name,
      ammo: slot.ammo,
      reserve: slot.reserve,
      owned: !!slot.owned
    };
  }

  function mergeSlot(slot, src) {
    if (!src) return;
    if (src.name != null) slot.name = String(src.name);
    if (src.ammo !== undefined) slot.ammo = src.ammo;
    if (src.reserve !== undefined) slot.reserve = src.reserve;
    if (src.owned != null) slot.owned = !!src.owned;
  }

  function applySlots(next) {
    var i;
    var id;
    if (Array.isArray(next)) {
      for (i = 0; i < next.length; i++) {
        id = next[i] && next[i].id != null ? slotIndex(next[i].id) : i;
        if (id >= 0 && id < slots.length) mergeSlot(slots[id], next[i]);
      }
      return;
    }
    if (!next || typeof next !== 'object') return;
    for (i = 0; i < slots.length; i++) {
      if (next[slots[i].id]) mergeSlot(slots[i], next[slots[i].id]);
    }
  }

  function applyWeapon(weapon) {
    if (typeof weapon === 'string') {
      hud.weapon.name = weapon;
      return;
    }
    if (!weapon || typeof weapon !== 'object') return;
    if (weapon.name != null) hud.weapon.name = String(weapon.name);
    if (weapon.ammo !== undefined) hud.weapon.ammo = weapon.ammo;
    if (weapon.reserve !== undefined) hud.weapon.reserve = weapon.reserve;
    var slot = weapon.slot || weapon.category || weapon.id;
    if (slot && slotIndex(slot) >= 0) hud.weapon.slot = canonicalSlot(slot);
    var i = slotIndex(hud.weapon.slot);
    if (i < 0) return;
    if (weapon.name != null) slots[i].name = hud.weapon.name;
    if (weapon.ammo !== undefined) slots[i].ammo = hud.weapon.ammo;
    if (weapon.reserve !== undefined) slots[i].reserve = hud.weapon.reserve;
    if (weapon.owned != null) slots[i].owned = !!weapon.owned;
    else slots[i].owned = true;
  }

  function poly(g, pts) {
    var i;
    g.beginPath();
    g.moveTo(pts[0], pts[1]);
    for (i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath();
    g.fill();
  }

  function drawIcon(g, id) {
    if (id === 'pistol') {
      poly(g, [8, 13, 18, 13, 18, 12, 29, 12, 29, 17, 18, 17, 16, 17, 14, 27, 9, 27, 11, 17, 8, 17]);
    } else if (id === 'smg') {
      poly(g, [2, 15, 8, 14, 8, 18, 3, 21, 1, 18]);
      poly(g, [7, 13, 18, 13, 18, 18, 7, 18]);
      poly(g, [18, 13, 30, 13, 30, 17, 18, 17]);
      poly(g, [11, 18, 15, 18, 15, 27, 11, 27]);
    } else if (id === 'shotgun') {
      poly(g, [1, 14, 8, 13, 8, 18, 2, 22, 0, 18]);
      poly(g, [8, 12, 31, 12, 31, 16, 8, 16]);
      poly(g, [8, 16, 24, 16, 24, 18, 8, 18]);
      poly(g, [11, 18, 18, 18, 18, 21, 11, 21]);
    } else if (id === 'rifle') {
      poly(g, [1, 13, 8, 12, 8, 17, 3, 20, 1, 17]);
      poly(g, [7, 12, 19, 12, 19, 17, 7, 17]);
      poly(g, [19, 12, 31, 12, 31, 15, 19, 15]);
      poly(g, [11, 17, 15, 17, 14, 26, 10, 26]);
      poly(g, [20, 9, 26, 9, 26, 12, 20, 12]);
    } else if (id === 'sniper') {
      poly(g, [0, 15, 8, 14, 8, 18, 2, 23, 0, 19]);
      poly(g, [8, 14, 31, 15, 31, 17, 8, 18]);
      poly(g, [12, 8, 22, 8, 22, 14, 12, 14]);
      poly(g, [16, 6, 20, 6, 20, 8, 16, 8]);
    } else if (id === 'heavy') {
      poly(g, [4, 11, 24, 11, 24, 20, 4, 20]);
      poly(g, [24, 12, 31, 16, 24, 19]);
      poly(g, [8, 20, 13, 20, 14, 28, 9, 28]);
      poly(g, [14, 8, 20, 8, 20, 11, 14, 11]);
    } else if (id === 'throwables') {
      g.beginPath();
      if (g.ellipse) g.ellipse(16, 19, 7.2, 8.2, 0, 0, Math.PI * 2);
      else g.arc(16, 19, 8, 0, Math.PI * 2);
      g.fill();
      poly(g, [12, 11, 20, 11, 20, 14, 12, 14]);
      poly(g, [18, 7, 25, 8, 24, 11, 18, 10]);
    } else {
      poly(g, [14, 2, 18, 3, 20, 16, 18, 29, 14, 29, 13, 16]);
    }
  }

  function paintIcon(g, id, x, y, size, color) {
    g.save();
    g.translate(x, y);
    g.scale(size / 32, size / 32);
    g.translate(-16, -16);
    g.fillStyle = color || '#ffffff';
    drawIcon(g, id);
    g.restore();
  }

  function paintWeaponIcon() {
    if (!weaponCanvas) return;
    var g = weaponCanvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, weaponCanvas.width, weaponCanvas.height);
    paintIcon(g, iconId(hud.weapon.slot), 34, 35, 46, 'rgba(0, 0, 0, 0.8)');
    paintIcon(g, iconId(hud.weapon.slot), 32, 32, 46, '#ffffff');
  }

  function paintReadout() {
    if (!root) return;
    var i;
    for (i = 0; i < wantedEl.children.length; i++) {
      wantedEl.children[i].className = i < hud.wanted ? 'on' : 'off';
    }
    wantedEl.classList.toggle('hot', hud.wanted > 0);
    weaponNameEl.textContent = String(hud.weapon.name || 'Fists').toUpperCase();
    weaponAmmoEl.textContent = formatAmmo(hud.weapon.ammo, hud.weapon.reserve);
    moneyEl.textContent = formatMoney(hud.money);
    healthFill.style.width = (hud.health * 100) + '%';
    healthEl.classList.toggle('low', hud.health > 0 && hud.health <= 0.25);
    armorFill.style.width = (hud.armor * 100) + '%';
    armorEl.hidden = hud.armor <= 0;
    paintWeaponIcon();
  }

  function ensureStyle() {
    if (styleEl) return;
    styleEl = document.createElement('style');
    styleEl.id = 'gta-hud-style';
    styleEl.textContent = [
      '.gta-hud-root {',
      '  position: fixed;',
      '  inset: 0;',
      '  z-index: 32;',
      '  pointer-events: none;',
      '  font-family: "Trebuchet MS", "Segoe UI", sans-serif;',
      '  color: #f4f1ea;',
      '  user-select: none;',
      '  -webkit-user-select: none;',
      '}',
      '.gta-hud-root[hidden], .gta-wheel[hidden], .gta-armor[hidden] { display: none !important; }',
      '.gta-left {',
      '  position: absolute;',
      '  top: calc(12px + env(safe-area-inset-top));',
      '  left: calc(16px + env(safe-area-inset-left));',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 4px;',
      '}',
      '.gta-wanted {',
      '  display: flex;',
      '  gap: 5px;',
      '  font-size: 1.7rem;',
      '  line-height: 1;',
      '  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.85);',
      '}',
      '.gta-wanted .off { color: rgba(244, 241, 234, 0.28); }',
      '.gta-wanted .on { color: #f3d36b; }',
      '.gta-wanted.hot .on { animation: gtaHudStarFlash 0.45s steps(2) infinite; }',
      '@keyframes gtaHudStarFlash { 50% { opacity: 0.25; } }',
      '.gta-weapon { display: flex; align-items: center; gap: 8px; }',
      '.gta-weapon canvas { width: 46px; height: 46px; display: block; }',
      '.gta-weapon-copy { display: flex; flex-direction: column; gap: 1px; }',
      '.gta-weapon-name {',
      '  font-weight: 900;',
      '  letter-spacing: 0.08em;',
      '  font-size: 1rem;',
      '  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.85);',
      '}',
      '.gta-weapon-ammo {',
      '  font-weight: 800;',
      '  color: #f3d36b;',
      '  font-size: 0.92rem;',
      '  letter-spacing: 0.04em;',
      '  font-variant-numeric: tabular-nums;',
      '  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.85);',
      '}',
      '.gta-weapon-ammo:empty { display: none; }',
      '.gta-money {',
      '  position: absolute;',
      '  top: calc(12px + env(safe-area-inset-top));',
      '  right: calc(18px + env(safe-area-inset-right));',
      '  font-weight: 900;',
      '  font-size: clamp(1.45rem, 2.6vw, 2rem);',
      '  letter-spacing: 0.03em;',
      '  color: #3ddc6a;',
      '  font-variant-numeric: tabular-nums;',
      '  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.8);',
      '}',
      '.gta-stack {',
      '  position: absolute;',
      '  left: calc(16px + env(safe-area-inset-left));',
      '  bottom: calc(16px + env(safe-area-inset-bottom));',
      '  width: 176px;',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 5px;',
      '}',
      '.gta-bar {',
      '  box-sizing: border-box;',
      '  height: 12px;',
      '  border-radius: 999px;',
      '  background: rgba(18, 24, 32, 0.88);',
      '  border: 2px solid #d7deea;',
      '  overflow: hidden;',
      '}',
      '.gta-health-fill, .gta-armor-fill {',
      '  height: 100%;',
      '  width: 0;',
      '  border-radius: 999px;',
      '  transition: width 0.12s linear;',
      '}',
      '.gta-health-fill { background: #3ddc6a; }',
      '.gta-health.low .gta-health-fill { background: #e23d3d; }',
      '.gta-armor-fill { background: #4aa3ff; }',
      '.gta-map {',
      '  box-sizing: border-box;',
      '  width: 100%;',
      '  aspect-ratio: 1;',
      '  border-radius: 50%;',
      '  overflow: hidden;',
      '  border: 4px solid #e7eef8;',
      '  background: #121820;',
      '  box-shadow: 0 0 0 4px rgba(18, 24, 32, 0.55);',
      '  position: relative;',
      '}',
      '.gta-map canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }',
      '.gta-wheel { position: absolute; inset: 0; pointer-events: auto; touch-action: none; }',
      '.gta-wheel canvas { width: 100%; height: 100%; display: block; }',
      '@media (max-width: 900px) {',
      '  .gta-stack { width: 68px; left: calc(8px + env(safe-area-inset-left)); bottom: calc(118px + env(safe-area-inset-bottom)); }',
      '  .gta-wanted { font-size: 1.15rem; }',
      '  .gta-money { font-size: 1.15rem; }',
      '  .gta-left { top: calc(8px + env(safe-area-inset-top)); }',
      '}',
      '@media (max-height: 520px) {',
      '  .gta-stack { width: 62px; left: calc(8px + env(safe-area-inset-left)); bottom: calc(112px + env(safe-area-inset-bottom)); }',
      '}',
      'body.touch-device .gta-stack { left: calc(8px + env(safe-area-inset-left)); right: auto; top: auto; bottom: calc(112px + env(safe-area-inset-bottom)); width: 64px; }',
      'body.touch-device.portrait .gta-stack { width: 72px; bottom: calc(128px + env(safe-area-inset-bottom)); }',
      'body.touch-device.portrait .gta-left { top: calc(8px + env(safe-area-inset-top)); max-width: 108px; }',
      'body.touch-device.portrait .gta-weapon { margin-top: 58px; }',
      'body.touch-device.portrait .gta-weapon canvas { width: 28px; height: 28px; }',
      'body.touch-device.portrait .gta-weapon-name { font-size: 0.72rem; }',
      'body.touch-device.portrait .gta-wanted { font-size: 1.05rem; }',
      'body.touch-device .gta-money { right: calc(86px + env(safe-area-inset-right)); }'
    ].join('\n');
    document.head.appendChild(styleEl);
  }

  function el(tag, className) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    return node;
  }

  function build() {
    var i;
    root = el('div', 'gta-hud-root');
    root.setAttribute('data-gta-hud', 'true');

    var left = el('div', 'gta-left');
    wantedEl = el('div', 'gta-wanted');
    wantedEl.setAttribute('aria-label', 'Wanted level');
    for (i = 0; i < STARS; i++) {
      var star = el('span', 'off');
      star.textContent = '\u2605';
      wantedEl.appendChild(star);
    }
    var weapon = el('div', 'gta-weapon');
    weaponCanvas = el('canvas');
    weaponCanvas.width = 64;
    weaponCanvas.height = 64;
    weaponCanvas.setAttribute('aria-hidden', 'true');
    var copy = el('div', 'gta-weapon-copy');
    weaponNameEl = el('div', 'gta-weapon-name');
    weaponAmmoEl = el('div', 'gta-weapon-ammo');
    copy.appendChild(weaponNameEl);
    copy.appendChild(weaponAmmoEl);
    weapon.appendChild(weaponCanvas);
    weapon.appendChild(copy);
    left.appendChild(wantedEl);
    left.appendChild(weapon);

    moneyEl = el('div', 'gta-money');
    moneyEl.setAttribute('aria-label', 'Cash');

    var stack = el('div', 'gta-stack');
    armorEl = el('div', 'gta-bar gta-armor');
    armorEl.hidden = true;
    armorFill = el('div', 'gta-armor-fill');
    armorEl.appendChild(armorFill);
    healthEl = el('div', 'gta-bar gta-health');
    healthFill = el('div', 'gta-health-fill');
    healthEl.appendChild(healthFill);
    var mapWrap = el('div', 'gta-map');
    mapCanvas = el('canvas');
    mapCanvas.setAttribute('aria-label', 'Minimap');
    mapWrap.appendChild(mapCanvas);
    stack.appendChild(armorEl);
    stack.appendChild(healthEl);
    stack.appendChild(mapWrap);

    wheelEl = el('div', 'gta-wheel');
    wheelEl.hidden = true;
    wheelEl.setAttribute('aria-label', 'Weapon wheel');
    wheelCanvas = el('canvas');
    wheelEl.appendChild(wheelCanvas);
    wheelEl.addEventListener('pointerdown', onPointerDown);
    wheelEl.addEventListener('pointermove', onPointerMove);
    wheelEl.addEventListener('pointerup', onPointerUp);
    wheelEl.addEventListener('pointercancel', onPointerUp);
    wheelEl.addEventListener('contextmenu', onContextMenu);
    wheelEl.addEventListener('wheel', onWheelNav, { passive: false });

    root.appendChild(left);
    root.appendChild(moneyEl);
    root.appendChild(stack);
    root.appendChild(wheelEl);
    paintReadout();
    return root;
  }

  function mount(parent) {
    if (!parent && !document.body) return null;
    ensureStyle();
    parent = parent || document.body;
    if (root) {
      if (root.parentNode !== parent) parent.appendChild(root);
      return root;
    }
    build();
    parent.appendChild(root);
    start();
    return root;
  }

  function ensure() {
    if (root) return root;
    return mount(document.body);
  }

  function unmount() {
    closeWheel();
    stop();
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = null;
    wantedEl = null;
    weaponCanvas = null;
    weaponNameEl = null;
    weaponAmmoEl = null;
    moneyEl = null;
    armorEl = null;
    armorFill = null;
    healthEl = null;
    healthFill = null;
    mapCanvas = null;
    wheelEl = null;
    wheelCanvas = null;
  }

  function show() {
    if (!ensure()) return;
    root.hidden = false;
  }

  function hide() {
    closeWheel();
    if (root) root.hidden = true;
  }

  function set(next) {
    if (!ensure()) return snapshot();
    if (!next) return snapshot();
    if (next.wanted != null) hud.wanted = clamp(Math.round(Number(next.wanted) || 0), 0, STARS);
    if (next.money != null) hud.money = next.money;
    if (next.health != null) hud.health = readRatio(next.health, next.healthMax);
    if (next.armor === null) hud.armor = 0;
    else if (next.armor != null) hud.armor = readRatio(next.armor, next.armorMax);
    if (next.slots) applySlots(next.slots);
    if (next.weapon != null) applyWeapon(next.weapon);
    if (next.x != null) hud.x = Number(next.x) || 0;
    if (next.z != null) hud.z = Number(next.z) || 0;
    if (next.px != null) hud.x = Number(next.px) || 0;
    if (next.pz != null) hud.z = Number(next.pz) || 0;
    if (next.yaw != null) hud.yaw = Number(next.yaw) || 0;
    if (next.icons) hud.icons = next.icons;
    if (next.route) hud.route = next.route;
    paintReadout();
    if (!wheel.open) {
      var equipped = slotIndex(hud.weapon.slot);
      if (equipped >= 0) wheel.index = equipped;
    }
    return snapshot();
  }

  function fitBuffer(canvas) {
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(2, Math.round(rect.width * dpr));
    var h = Math.max(2, Math.round(rect.height * dpr));
    if (rect.width < 8 || rect.height < 8) return false;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return true;
  }

  function paintFallback(canvas) {
    var g = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    var cx = w / 2;
    var cy = h / 2;
    var radius = Math.min(cx, cy) - 2;
    var scale = (radius - 10) / 78;
    var cell = 34;
    var reach = 90;
    var i0 = Math.floor((hud.x - reach) / cell);
    var i1 = Math.ceil((hud.x + reach) / cell);
    var j0 = Math.floor((hud.z - reach) / cell);
    var j1 = Math.ceil((hud.z + reach) / cell);
    var i;
    var j;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    g.save();
    g.beginPath();
    g.arc(cx, cy, radius, 0, Math.PI * 2);
    g.clip();
    g.translate(cx, cy);
    g.rotate(hud.yaw);
    g.fillStyle = '#2a3038';
    g.fillRect(-radius * 3, -radius * 3, radius * 6, radius * 6);
    g.fillStyle = '#8d877c';
    for (i = i0; i <= i1; i++) {
      for (j = j0; j <= j1; j++) {
        var bx = -(((i + 1) * cell - 6) - hud.x) * scale;
        var by = -(((j + 1) * cell - 6) - hud.z) * scale;
        g.fillRect(bx, by, (cell - 12) * scale, (cell - 12) * scale);
      }
    }
    g.fillStyle = '#1c2228';
    var road = Math.max(2, 7 * scale);
    for (j = j0; j <= j1; j++) {
      var ry = -(j * cell - hud.z) * scale;
      g.fillRect(-(i1 * cell - hud.x) * scale, ry - road / 2, (i1 - i0) * cell * scale, road);
    }
    for (i = i0; i <= i1; i++) {
      var rx = -(i * cell - hud.x) * scale;
      var yNorth = -(j1 * cell - hud.z) * scale;
      g.fillRect(rx - road / 2, yNorth, road, (j1 - j0) * cell * scale);
    }
    if (hud.route && hud.route.length > 1) {
      g.beginPath();
      for (i = 0; i < hud.route.length; i++) {
        var sx = -(hud.route[i].x - hud.x) * scale;
        var sy = -(hud.route[i].z - hud.z) * scale;
        if (i === 0) g.moveTo(sx, sy);
        else g.lineTo(sx, sy);
      }
      g.strokeStyle = '#e85cff';
      g.lineWidth = 4;
      g.lineJoin = 'round';
      g.stroke();
    }
    for (i = 0; i < hud.icons.length; i++) {
      var item = hud.icons[i];
      var ix = -(item.x - hud.x) * scale;
      var iy = -(item.z - hud.z) * scale;
      g.fillStyle = item.kind === 'cop' ? '#ff4455' : (item.kind === 'waypoint' ? '#e85cff' : '#f3d36b');
      g.beginPath();
      g.arc(ix, iy, 4.5, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#f4f1ea';
    g.font = '700 14px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('N', 0, -(radius - 16));
    g.restore();
    g.fillStyle = '#f4f1ea';
    g.strokeStyle = '#12161c';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(cx, cy - 12);
    g.lineTo(cx + 8, cy + 9);
    g.lineTo(cx, cy + 4);
    g.lineTo(cx - 8, cy + 9);
    g.closePath();
    g.fill();
    g.stroke();
  }

  function paintMap(now) {
    if (!mapCanvas || !fitBuffer(mapCanvas)) return;
    var map = window.CityMap;
    if (map && typeof map.drawRadar === 'function') {
      try {
        map.drawRadar(
          mapCanvas,
          hud.x,
          hud.z,
          hud.yaw,
          hud.icons || [],
          hud.route || [],
          now || 0
        );
        return;
      } catch (err) {
        /* CityMap is on the page but not ready yet. */
      }
    }
    paintFallback(mapCanvas);
  }

  function wheelGeom(w, h) {
    var outer = Math.min(w, h) * 0.34;
    var inner = outer * 0.48;
    return { cx: w / 2, cy: h / 2, outer: outer, inner: inner };
  }

  function ringWedge(g, cx, cy, inner, outer, a0, a1) {
    g.beginPath();
    g.arc(cx, cy, outer, a0, a1, false);
    g.arc(cx, cy, inner, a1, a0, true);
    g.closePath();
  }

  function centerAmmo(slot) {
    if (!slot || slot.owned === false) return 'Empty';
    return formatAmmo(slot.ammo, slot.reserve);
  }

  function paintWheel() {
    if (!wheelCanvas || !wheel.open) return;
    var rect = wheelCanvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var bw = Math.max(2, Math.round(rect.width * dpr));
    var bh = Math.max(2, Math.round(rect.height * dpr));
    if (rect.width < 8 || rect.height < 8) return;
    if (wheelCanvas.width !== bw || wheelCanvas.height !== bh) {
      wheelCanvas.width = bw;
      wheelCanvas.height = bh;
    }
    var g = wheelCanvas.getContext('2d');
    var geom = wheelGeom(rect.width, rect.height);
    var sweep = Math.PI * 2 / SLOT_IDS.length;
    var gap = 0.055;
    var i;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, rect.width, rect.height);
    g.fillStyle = 'rgba(8, 10, 14, 0.34)';
    g.fillRect(0, 0, rect.width, rect.height);
    for (i = 0; i < SLOT_IDS.length; i++) {
      var center = -Math.PI / 2 + i * sweep;
      var a0 = center - sweep / 2 + gap;
      var a1 = center + sweep / 2 - gap;
      var hot = i === wheel.index;
      var outer = hot ? geom.outer + 10 : geom.outer;
      ringWedge(g, geom.cx, geom.cy, geom.inner, outer, a0, a1);
      g.fillStyle = hot ? 'rgba(236, 239, 242, 0.86)' : 'rgba(176, 182, 190, 0.5)';
      g.fill();
      g.lineWidth = hot ? 3 : 2;
      g.strokeStyle = hot ? '#ffffff' : 'rgba(255, 255, 255, 0.28)';
      g.stroke();
    }
    for (i = 0; i < SLOT_IDS.length; i++) {
      var ang = -Math.PI / 2 + i * sweep;
      var orbit = (geom.inner + geom.outer) / 2;
      var size = Math.max(28, (geom.outer - geom.inner) * 0.58);
      var alpha = slots[i].owned === false ? (i === wheel.index ? 0.95 : 0.4) : 1;
      var ix = geom.cx + Math.cos(ang) * orbit;
      var iy = geom.cy + Math.sin(ang) * orbit;
      g.save();
      g.globalAlpha = alpha;
      paintIcon(g, SLOT_IDS[i], ix, iy, size * 1.08, 'rgba(10, 12, 16, 0.92)');
      paintIcon(g, SLOT_IDS[i], ix, iy, size, '#ffffff');
      g.restore();
    }
    var slot = slots[wheel.index];
    var label = String(slot.name || SLOT_LABEL[slot.id] || '').toUpperCase();
    var ammoText = centerAmmo(slot);
    var nameSize = Math.max(16, Math.round(geom.inner * 0.2));
    g.beginPath();
    g.arc(geom.cx, geom.cy, geom.inner - 8, 0, Math.PI * 2);
    g.fillStyle = 'rgba(8, 10, 14, 0.94)';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    g.stroke();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '900 ' + nameSize + 'px "Trebuchet MS", "Segoe UI", sans-serif';
    while (nameSize > 12 && g.measureText(label).width > geom.inner * 1.55) {
      nameSize -= 1;
      g.font = '900 ' + nameSize + 'px "Trebuchet MS", "Segoe UI", sans-serif';
    }
    g.fillStyle = '#f4f1ea';
    g.fillText(label, geom.cx, ammoText ? geom.cy - nameSize * 0.48 : geom.cy);
    if (ammoText) {
      g.font = '800 ' + Math.max(13, Math.round(nameSize * 0.72)) + 'px "Trebuchet MS", "Segoe UI", sans-serif';
      g.fillStyle = ammoText === 'Empty' ? '#9aa3b2' : '#f3d36b';
      g.fillText(ammoText, geom.cx, geom.cy + nameSize * 0.62);
    }
  }

  function paint(now) {
    if (!root || root.hidden || document.hidden) return;
    paintMap(now || 0);
    if (wheel.open) paintWheel();
  }

  function frame(now) {
    if (!looping) return;
    paint(now);
    window.requestAnimationFrame(frame);
  }

  function start() {
    if (looping) return;
    looping = true;
    window.requestAnimationFrame(frame);
  }

  function stop() {
    looping = false;
  }

  function draw(now) {
    paint(now || (window.performance ? window.performance.now() : 0));
  }

  function indexFromAngle(dx, dy) {
    var sweep = Math.PI * 2 / SLOT_IDS.length;
    var fromTop = Math.atan2(dy, dx) + Math.PI / 2;
    if (fromTop < 0) fromTop += Math.PI * 2;
    var shifted = fromTop + sweep / 2;
    if (shifted >= Math.PI * 2) shifted -= Math.PI * 2;
    return Math.floor(shifted / sweep) % SLOT_IDS.length;
  }

  function indexAt(clientX, clientY) {
    if (!wheelCanvas) return -1;
    var rect = wheelCanvas.getBoundingClientRect();
    var geom = wheelGeom(rect.width, rect.height);
    var dx = clientX - rect.left - geom.cx;
    var dy = clientY - rect.top - geom.cy;
    if (Math.sqrt(dx * dx + dy * dy) < geom.inner * 0.78) return -1;
    return indexFromAngle(dx, dy);
  }

  function point(x, y) {
    var i = indexAt(x, y);
    if (i >= 0) wheel.index = i;
    return wheel.index;
  }

  function highlight(id) {
    var i = slotIndex(id);
    if (i >= 0) wheel.index = i;
    return wheel.index;
  }

  function cycle(dir) {
    wheel.index = (wheel.index + dir + SLOT_IDS.length) % SLOT_IDS.length;
    return wheel.index;
  }

  function markSlow(on) {
    if (!root) return;
    if (on) root.setAttribute('data-slowmo', 'true');
    else root.removeAttribute('data-slowmo');
  }

  function openWheel() {
    if (!ensure()) return false;
    if (!wheel.open) window.addEventListener('keydown', onKey, true);
    wheel.open = true;
    var equipped = slotIndex(hud.weapon.slot);
    if (equipped >= 0) wheel.index = equipped;
    wheelEl.hidden = false;
    markSlow(true);
    return true;
  }

  function closeWheel() {
    if (!wheel.open) return false;
    wheel.open = false;
    pressing = false;
    if (wheelEl) wheelEl.hidden = true;
    markSlow(false);
    window.removeEventListener('keydown', onKey, true);
    return false;
  }

  function toggleWheel() {
    if (wheel.open) closeWheel();
    else openWheel();
    return wheel.open;
  }

  function confirm() {
    var pick = copySlot(slots[wheel.index] || slots[0]);
    closeWheel();
    if (selectFn) selectFn(pick);
    return pick;
  }

  function onSelect(fn) {
    selectFn = typeof fn === 'function' ? fn : null;
    return selectFn;
  }

  function onKey(e) {
    if (!wheel.open) return;
    if (e.key === 'Escape') {
      closeWheel();
      e.preventDefault();
      e.stopPropagation();
    } else if (e.key === 'Enter' || e.key === ' ') {
      confirm();
      e.preventDefault();
      e.stopPropagation();
    } else if (e.key === 'ArrowRight' || e.key === 'e' || e.key === 'E') {
      cycle(1);
      e.preventDefault();
      e.stopPropagation();
    } else if (e.key === 'ArrowLeft' || e.key === 'q' || e.key === 'Q') {
      cycle(-1);
      e.preventDefault();
      e.stopPropagation();
    }
  }

  function onPointerDown(e) {
    if (!wheel.open) return;
    pressing = true;
    if (wheelEl.setPointerCapture) {
      try { wheelEl.setPointerCapture(e.pointerId); } catch (err) { /* already released */ }
    }
    point(e.clientX, e.clientY);
    e.preventDefault();
  }

  function onPointerMove(e) {
    if (!wheel.open) return;
    point(e.clientX, e.clientY);
  }

  function onPointerUp(e) {
    if (!pressing) return;
    pressing = false;
    if (!wheel.open) return;
    var i = indexAt(e.clientX, e.clientY);
    if (i < 0) closeWheel();
    else {
      wheel.index = i;
      confirm();
    }
  }

  function onContextMenu(e) {
    e.preventDefault();
    closeWheel();
  }

  function onWheelNav(e) {
    if (!wheel.open) return;
    e.preventDefault();
    cycle(e.deltaY > 0 ? 1 : -1);
  }

  function slowMo() {
    return wheel.open;
  }

  function categories() {
    return SLOT_IDS.slice();
  }

  function snapshot() {
    var list = [];
    var i;
    for (i = 0; i < slots.length; i++) list.push(copySlot(slots[i]));
    return {
      wanted: hud.wanted,
      money: hud.money,
      health: hud.health,
      armor: hud.armor,
      weapon: {
        name: hud.weapon.name,
        ammo: hud.weapon.ammo,
        reserve: hud.weapon.reserve,
        slot: hud.weapon.slot
      },
      yaw: hud.yaw,
      x: hud.x,
      z: hud.z,
      slowMo: wheel.open,
      wheelOpen: wheel.open,
      slot: copySlot(slots[wheel.index] || slots[0]),
      slots: list
    };
  }

  window.GtaHud = {
    mount: mount,
    unmount: unmount,
    show: show,
    hide: hide,
    set: set,
    draw: draw,
    openWheel: openWheel,
    closeWheel: closeWheel,
    toggleWheel: toggleWheel,
    point: point,
    highlight: highlight,
    confirm: confirm,
    onSelect: onSelect,
    slowMo: slowMo,
    wheelOpen: function () { return wheel.open; },
    categories: categories,
    state: snapshot
  };
})();
