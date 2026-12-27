/*
 * Character wheel for Crime City: JJ, Damien, and Lucky.
 * Classic script. No imports. Public API: window.GtaCharacters
 * A THREE camera is used only when boot() is given one.
 *
 * Each man keeps his own spot and his own ability meter.
 * Money and story do not. There is one wallet and one job list,
 * the CityLife save. This file never writes that save, never calls
 * trySpend, and never stores cash or a mission index on a character.
 * shared() reads CityLife live. Switching does not copy or split it.
 *
 * Spots start at home: JJ on the Grove porch, Damien and Lucky
 * outside their bungalows on the crew block (the same places the
 * map builds). step() remembers the active man's feet while he is
 * being played. The other two wait where they were left.
 *
 * pick() or confirm() plays the switch. The camera pulls up and out
 * from the man you are leaving, slides across the sky, then comes
 * down on the other man's own spot. The dive does not use the spot
 * you left. While that plays, step().switching is true and
 * step().camera is the pose to copy. On the frame the dive starts,
 * handoff is true and active() is already the new id: move the
 * player to spot() then. On the frame the camera has landed,
 * arrived is true and camera is the on-foot follow pose (5.6 back,
 * 2.8 up, looking 2.2 ahead). After that, camera is null and the
 * game's own follow cam should take over. If boot({ camera }) was
 * set, those poses are written onto it.
 *
 * Pass step() an unscaled dt. Ability time is real seconds. The host
 * multiplies its world step by timeScale, incoming hits by
 * damageTaken, punches by meleeDamage, and shots by gunDamage.
 *
 * JJ, ability 'slowmo' — Slow-mo driving. Hold it while driving.
 *   timeScale 0.35. Aiming or standing does not spend the meter.
 * Damien, ability 'aim' — Bullet-time aim. Hold it while aiming.
 *   timeScale 0.25. Driving does not spend it. Damage stays 1.
 * Lucky, ability 'rage' — Rage. Hold it. timeScale stays 1.
 *   damageTaken 0.5, meleeDamage 2, gunDamage 1.75.
 *
 * Meters start full. They drain only while the ability is on
 * (JJ about 4.5s, Damien about 3.6s, Lucky about 7s) and refill
 * in about 20s when it is off. Empty locks until the hold is let go.
 * Multipliers stay neutral while the camera is switching.
 *
 * boot(opts) -> this API
 *   opts.camera     Camera to move during a switch. fov is kept.
 *   opts.onHandoff(id, spot)  Dive started. id is now active.
 *   opts.onSwitch(id, spot)   Camera has landed.
 *   opts.parent     DOM parent for the wheel. Default document.body.
 *   opts.hud        DOM parent for the meter. Default #hud.
 *   opts.mount      false skips DOM.
 * roster() -> [{ id, name, ability, abilityName, look, blurb,
 *   meter, spot, active }]. No money, mission, or story fields.
 * get(id) -> one of those, or null
 * active() -> 'jj' | 'damien' | 'lucky'
 * spot(id) -> { x, y, z, yaw } copy, or null
 * spots() -> { jj, damien, lucky }
 * noteSpot(id, { x, y, z, yaw }) -> bool
 *   Refused for either man in a switch, so the dive stays put.
 * followPose(id) -> { position: {x,y,z}, lookAt: {x,y,z}, fov }
 * open() close() toggle() isOpen() -> bool
 * focus() -> highlighted wheel id
 * cycle(dir) -> new focus. Negative goes backward. Wraps.
 * confirm() -> bool. True when a zoom to the highlight started.
 * pick(id, fromSpot) -> bool. True when a zoom started.
 *   fromSpot is saved on the man you leave before the pull-out.
 * hold(on) trigger() release()
 *   The ability button. A boolean ctx.ability on step() wins.
 * meter(id) -> 0..1, or null
 * meters() -> { jj, damien, lucky }
 * mods() -> { timeScale, damageTaken, meleeDamage, gunDamage }
 *   The multipliers from the last step(). Neutral before that,
 *   and neutral while the camera is switching.
 * step(dt, ctx) -> frame
 *   ctx.x ctx.y ctx.z ctx.yaw  Active feet. Stored when not switching.
 *   ctx.driving   JJ's gate.
 *   ctx.aiming    Damien's gate.
 *   ctx.ability   Hold this frame, when it is a boolean.
 *   Returns { id, name, ability, abilityName, meter, abilityOn,
 *     timeScale, damageTaken, meleeDamage, gunDamage, switching,
 *     phase, handoff, arrived, to, spot, camera, shared }.
 *   phase is 'out', 'across', 'in', or null.
 *   to is the destination id while switching, otherwise null.
 *   camera is the pose while switching and on the landing frame,
 *   otherwise null. spot is the active man's spot.
 * shared() -> { money, mission, boss, active } from CityLife.
 *   Missing pieces are null. Nothing here is cached per character.
 * mount(parent) -> the wheel element, or null
 * mountHud(parent) -> the ability meter element, or null
 * switching() -> bool
 */
(function () {
  'use strict';

  var ORIGIN_X = 18;
  var ORIGIN_Z = -68;
  var CELL = 34;
  var REFILL = 0.05;
  var PHASE_TIME = { out: 0.72, across: 0.5, in: 0.8 };
  var FOLLOW_DIST = 5.6;
  var FOLLOW_UP = 2.8;
  var LOOK_AHEAD = 2.2;
  var LOOK_UP = 1.3;

  var baseFov = 62;
  var cam = null;
  var zoom = null;
  var onHandoff = null;
  var onSwitch = null;
  var latch = false;
  var wheelOpen = false;
  var stepping = false;
  var activeId = 'jj';
  var focusId = 'jj';
  var wheelEl = null;
  var hudEl = null;
  var hubEl = null;
  var hudNameEl = null;
  var hudFillEl = null;
  var sliceEls = {};
  var fillEls = {};
  var lastMods = neutralMods();
  var lastResult = null;
  var abilityOn = false;

  function blockCenter(ix, iz) {
    return {
      x: ORIGIN_X + (ix + 0.5) * CELL,
      z: ORIGIN_Z + (iz + 0.5) * CELL
    };
  }

  // Grove safehouse porch. Same offsets map-v3 uses for JJ's spawn.
  function grovePorch() {
    var c = blockCenter(3, 1);
    var porchX0 = c.x - 6.1 - 2.55;
    return { x: porchX0 - 1.7, y: 0.42, z: c.z + 0.15, yaw: Math.PI / 2 };
  }

  // Crew bungalow doormat. Index 0 is Damien, 1 is Lucky.
  function bungalowDoor(index) {
    var c = blockCenter(2, 1);
    var cz = c.z + [-7.35, -2.45, 2.45, 7.35][index];
    var eastX = c.x + 5.4 + 2.5;
    return { x: eastX + 0.85, y: 0.22, z: cz + 1.72, yaw: Math.PI / 2 };
  }

  function makeChar(def, home) {
    return {
      id: def.id,
      name: def.name,
      ability: def.ability,
      abilityName: def.abilityName,
      look: def.look,
      blurb: def.blurb,
      gate: def.gate,
      timeScale: def.timeScale,
      damageTaken: def.damageTaken,
      meleeDamage: def.meleeDamage,
      gunDamage: def.gunDamage,
      drain: def.drain,
      color: def.color,
      meter: 1,
      lock: false,
      spot: copySpot(home)
    };
  }

  var DEFS = [
    {
      id: 'jj',
      name: 'JJ',
      ability: 'slowmo',
      abilityName: 'Slow-mo driving',
      look: 'Buzz cut, white tank, blue jeans.',
      blurb: 'Time eases off while he has the wheel.',
      gate: 'driving',
      timeScale: 0.35,
      damageTaken: 1,
      meleeDamage: 1,
      gunDamage: 1,
      drain: 0.22,
      color: '#f3d36b',
      home: grovePorch()
    },
    {
      id: 'damien',
      name: 'Damien',
      ability: 'aim',
      abilityName: 'Bullet-time aim',
      look: 'Green shirt, gold chain, Grove Street.',
      blurb: 'Aim and the street drops into bullet time.',
      gate: 'aiming',
      timeScale: 0.25,
      damageTaken: 1,
      meleeDamage: 1,
      gunDamage: 1,
      drain: 0.28,
      color: '#1f8a4c',
      home: bungalowDoor(0)
    },
    {
      id: 'lucky',
      name: 'Lucky',
      ability: 'rage',
      abilityName: 'Rage',
      look: 'Bandana, white shirt, blue jeans.',
      blurb: 'Rage cuts what he takes and hits harder.',
      gate: 'any',
      timeScale: 1,
      damageTaken: 0.5,
      meleeDamage: 2,
      gunDamage: 1.75,
      drain: 0.14,
      color: '#e23b3b',
      home: bungalowDoor(1)
    }
  ];

  var IDS = ['jj', 'damien', 'lucky'];
  var chars = {};
  var di;
  for (di = 0; di < DEFS.length; di++) {
    chars[DEFS[di].id] = makeChar(DEFS[di], DEFS[di].home);
  }

  function neutralMods() {
    return { timeScale: 1, damageTaken: 1, meleeDamage: 1, gunDamage: 1 };
  }

  function copyMods(m) {
    return {
      timeScale: m.timeScale,
      damageTaken: m.damageTaken,
      meleeDamage: m.meleeDamage,
      gunDamage: m.gunDamage
    };
  }

  function copySpot(s) {
    return { x: s.x, y: s.y, z: s.z, yaw: s.yaw };
  }

  function copyPose(p) {
    return {
      position: { x: p.position.x, y: p.position.y, z: p.position.z },
      lookAt: { x: p.lookAt.x, y: p.lookAt.y, z: p.lookAt.z },
      fov: p.fov
    };
  }

  function finite(n) {
    return typeof n === 'number' && isFinite(n);
  }

  function clamp01(u) {
    if (u < 0) return 0;
    if (u > 1) return 1;
    return u;
  }

  function lerp(a, b, u) {
    return a + (b - a) * u;
  }

  function smooth(u) {
    return u * u * (3 - 2 * u);
  }

  function indexOfId(id) {
    var i;
    for (i = 0; i < IDS.length; i++) if (IDS[i] === id) return i;
    return -1;
  }

  function followOf(spot) {
    var fx = Math.sin(spot.yaw);
    var fz = Math.cos(spot.yaw);
    return {
      position: {
        x: spot.x - fx * FOLLOW_DIST,
        y: spot.y + FOLLOW_UP,
        z: spot.z - fz * FOLLOW_DIST
      },
      lookAt: {
        x: spot.x + fx * LOOK_AHEAD,
        y: spot.y + LOOK_UP,
        z: spot.z + fz * LOOK_AHEAD
      },
      fov: baseFov
    };
  }

  function skyOf(spot) {
    return {
      position: { x: spot.x + 6, y: spot.y + 76, z: spot.z + 22 },
      lookAt: { x: spot.x, y: spot.y + 1.2, z: spot.z },
      fov: baseFov + 12
    };
  }

  function lerpPose(a, b, u) {
    return {
      position: {
        x: lerp(a.position.x, b.position.x, u),
        y: lerp(a.position.y, b.position.y, u),
        z: lerp(a.position.z, b.position.z, u)
      },
      lookAt: {
        x: lerp(a.lookAt.x, b.lookAt.x, u),
        y: lerp(a.lookAt.y, b.lookAt.y, u),
        z: lerp(a.lookAt.z, b.lookAt.z, u)
      },
      fov: lerp(a.fov, b.fov, u)
    };
  }

  // out: leave HIS follow cam and climb. across: slide at altitude.
  // in: descend onto the other man's spot only.
  function poseNow() {
    var u = smooth(clamp01(zoom.t));
    if (zoom.phase === 'out') return lerpPose(followOf(zoom.from), skyOf(zoom.from), u);
    if (zoom.phase === 'across') return lerpPose(skyOf(zoom.from), skyOf(zoom.to), u);
    return lerpPose(skyOf(zoom.to), followOf(zoom.to), u);
  }

  function applyPose(camera, pose) {
    if (!camera || !camera.position || !pose) return;
    camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    if (typeof camera.lookAt === 'function') {
      camera.lookAt(pose.lookAt.x, pose.lookAt.y, pose.lookAt.z);
    }
    if (typeof camera.fov === 'number' && camera.fov !== pose.fov) {
      camera.fov = pose.fov;
      if (typeof camera.updateProjectionMatrix === 'function') camera.updateProjectionMatrix();
    }
  }

  function advance(dt) {
    var idle = {
      handoff: false,
      arrived: false,
      switching: false,
      phase: null,
      to: null,
      pose: null
    };
    if (!zoom) return idle;

    var handoff = false;
    var guard = 0;
    while (zoom && dt > 0 && guard < 4) {
      guard += 1;
      var dur = PHASE_TIME[zoom.phase];
      var need = (1 - zoom.t) * dur;
      if (dt < need) {
        zoom.t += dt / dur;
        dt = 0;
        break;
      }
      dt -= need;
      zoom.t = 1;
      if (zoom.phase === 'in') {
        var endPose = followOf(zoom.to);
        var landed = zoom.toId;
        if (!zoom.handed) {
          zoom.handed = true;
          activeId = landed;
          focusId = landed;
          handoff = true;
        }
        zoom = null;
        return {
          handoff: handoff,
          arrived: true,
          switching: false,
          phase: null,
          to: null,
          pose: endPose
        };
      }
      if (zoom.phase === 'out') {
        zoom.phase = 'across';
        zoom.t = 0;
      } else {
        zoom.phase = 'in';
        zoom.t = 0;
        if (!zoom.handed) {
          zoom.handed = true;
          activeId = zoom.toId;
          focusId = zoom.toId;
          handoff = true;
        }
      }
    }

    if (!zoom) return idle;
    return {
      handoff: handoff,
      arrived: false,
      switching: true,
      phase: zoom.phase,
      to: zoom.toId,
      pose: poseNow()
    };
  }

  function held(ctx) {
    if (ctx && typeof ctx.ability === 'boolean') return ctx.ability;
    return latch;
  }

  function gateOpen(ch, ctx) {
    if (ch.gate === 'driving') return !!(ctx && ctx.driving);
    if (ch.gate === 'aiming') return !!(ctx && ctx.aiming);
    return true;
  }

  function updateMeter(ch, dt, ctx) {
    var want = held(ctx) && gateOpen(ch, ctx);
    if (!want) ch.lock = false;
    var on = want && !ch.lock && ch.meter > 0;
    if (on) {
      ch.meter -= ch.drain * dt;
      if (ch.meter <= 0) {
        ch.meter = 0;
        ch.lock = true;
        on = false;
      }
    } else if (!want && ch.meter < 1) {
      ch.meter = Math.min(1, ch.meter + REFILL * dt);
    }
    return on;
  }

  function modsFor(ch, on) {
    if (!on) return neutralMods();
    return {
      timeScale: ch.timeScale,
      damageTaken: ch.damageTaken,
      meleeDamage: ch.meleeDamage,
      gunDamage: ch.gunDamage
    };
  }

  function rememberLive(ctx) {
    var spot = chars[activeId].spot;
    spot.x = ctx.x;
    spot.z = ctx.z;
    if (finite(ctx.y)) spot.y = ctx.y;
    if (finite(ctx.yaw)) spot.yaw = ctx.yaw;
  }

  function pub(id) {
    var ch = chars[id];
    if (!ch) return null;
    return {
      id: ch.id,
      name: ch.name,
      ability: ch.ability,
      abilityName: ch.abilityName,
      look: ch.look,
      blurb: ch.blurb,
      meter: ch.meter,
      spot: copySpot(ch.spot),
      active: id === activeId
    };
  }

  // Live read. Not stored on JJ, Damien, or Lucky.
  function shared() {
    var life = window.CityLife;
    if (!life) return { money: null, mission: null, boss: null, active: null };
    var state = typeof life.state === 'function' ? life.state() : null;
    return {
      money: typeof life.money === 'function' ? life.money() : null,
      mission: state && finite(state.mission) ? state.mission : null,
      boss: state ? !!state.boss : null,
      active: state ? !!state.active : null
    };
  }

  function sharedLine() {
    var s = shared();
    if (s.money == null && s.mission == null && !s.boss) return 'One wallet. One story.';
    var cash = s.money == null ? 'Cash shared' : ('$' + s.money);
    var job = 'Story shared';
    if (s.boss) job = 'Story clear';
    else if (s.mission != null) job = 'Job ' + (s.mission + 1);
    return cash + ' · ' + job;
  }

  function canDom() {
    return typeof document !== 'undefined' && document && typeof document.createElement === 'function';
  }

  function ensureStyle() {
    if (!canDom() || document.getElementById('gta-characters-style')) return;
    var style = document.createElement('style');
    style.id = 'gta-characters-style';
    style.textContent = [
      '#gtaWheel{position:fixed;inset:0;z-index:95;display:flex;align-items:center;justify-content:center;',
      'background:rgba(12,16,22,.55);font-family:"Trebuchet MS","Segoe UI",sans-serif;color:#f4f1ea;}',
      '#gtaWheel[hidden]{display:none !important;}',
      '#gtaWheel .gta-card{background:#121820;border:4px solid #f3d36b;border-radius:16px;',
      'padding:18px 22px 16px;text-align:center;width:min(440px,92vw);}',
      '#gtaWheel h2{margin:0;color:#f3d36b;letter-spacing:.14em;font-size:1.4rem;}',
      '#gtaWheel .gta-note{margin:6px 0 0;font-weight:800;font-size:.85rem;color:#d7deea;}',
      '#gtaWheel .gta-ring{position:relative;width:340px;height:300px;margin:8px auto 0;}',
      '#gtaWheel .gta-hub{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);',
      'width:120px;font-weight:800;font-size:.82rem;color:#f3d36b;pointer-events:none;}',
      '#gtaWheel .gta-slice{position:absolute;width:132px;transform:translate(-50%,-50%);',
      'border:3px solid #7f8ea3;border-radius:12px;background:#1c2430;color:#f4f1ea;',
      'padding:8px 6px;cursor:pointer;font:800 .95rem "Trebuchet MS","Segoe UI",sans-serif;}',
      '#gtaWheel .gta-slice.focus{border-color:#f4f1ea;}',
      '#gtaWheel .gta-slice.on{background:#f3d36b;color:#1c2430;}',
      '#gtaWheel .gta-slice small{display:block;font-weight:800;font-size:.72rem;letter-spacing:.02em;}',
      '#gtaWheel .gta-track,#gtaAbility .gta-track{display:block;margin-top:5px;height:8px;',
      'border-radius:999px;background:#2a3340;border:2px solid #d7deea;overflow:hidden;}',
      '#gtaWheel .gta-fill,#gtaAbility .gta-fill{display:block;height:100%;width:100%;}',
      '#gtaAbility{position:absolute;left:16px;bottom:16px;z-index:6;min-width:180px;',
      'background:rgba(18,24,32,.9);border:3px solid #f3d36b;border-radius:10px;',
      'padding:6px 10px;font-weight:800;color:#f4f1ea;pointer-events:none;}',
      '#gtaAbility.hot{background:#f3d36b;color:#1c2430;}',
      '#gtaWheel .gta-hint{margin:8px 0 0;font-size:.78rem;font-weight:800;color:#d7deea;}'
    ].join('');
    document.head.appendChild(style);
  }

  function showWheel(open) {
    if (!wheelEl) return;
    wheelEl.hidden = !open;
    wheelEl.setAttribute('aria-hidden', open ? 'false' : 'true');
  }

  function paint() {
    if (hubEl) hubEl.textContent = sharedLine();
    var i;
    for (i = 0; i < IDS.length; i++) {
      var id = IDS[i];
      var btn = sliceEls[id];
      if (!btn) continue;
      btn.className = 'gta-slice' + (id === activeId ? ' on' : '') + (id === focusId ? ' focus' : '');
      var fill = fillEls[id];
      if (fill) fill.style.width = (chars[id].meter * 100) + '%';
    }
    if (hudEl) {
      var ch = chars[activeId];
      hudEl.style.borderColor = ch.color;
      hudEl.className = abilityOn ? 'hot' : '';
      var drivingNow = !!(window.Drop1Play && window.Drop1Play.driving && window.Drop1Play.driving());
      var label = ch.abilityName;
      if (ch.id === 'jj' && !drivingNow) label = 'Ability ready in a car';
      if (hudNameEl) hudNameEl.textContent = label + ' ' + Math.round(ch.meter * 100) + '%';
      if (hudFillEl) {
        hudFillEl.style.width = (ch.meter * 100) + '%';
        hudFillEl.style.background = ch.color;
      }
    }
  }

  function mount(parent) {
    if (!canDom() || !parent) return null;
    ensureStyle();
    if (wheelEl) return wheelEl;
    var root = document.createElement('div');
    root.id = 'gtaWheel';
    root.hidden = !wheelOpen;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Character wheel');
    root.setAttribute('aria-hidden', wheelOpen ? 'false' : 'true');
    root.addEventListener('pointerdown', function (e) { e.stopPropagation(); });

    var card = document.createElement('div');
    card.className = 'gta-card';
    var title = document.createElement('h2');
    title.textContent = 'CREW';
    var note = document.createElement('p');
    note.className = 'gta-note';
    note.textContent = 'Cash and jobs stay shared.';
    var ring = document.createElement('div');
    ring.className = 'gta-ring';
    var hub = document.createElement('div');
    hub.className = 'gta-hub';
    hubEl = hub;
    ring.appendChild(hub);

    var i;
    for (i = 0; i < IDS.length; i++) {
      (function (id, n) {
        var ch = chars[id];
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gta-slice';
        btn.style.borderColor = ch.color;
        var ang = -Math.PI / 2 + n * (Math.PI * 2 / 3);
        btn.style.left = (170 + Math.cos(ang) * 108) + 'px';
        btn.style.top = (150 + Math.sin(ang) * 108) + 'px';
        var name = document.createElement('strong');
        name.textContent = ch.name;
        var sub = document.createElement('small');
        sub.textContent = ch.abilityName;
        var track = document.createElement('span');
        track.className = 'gta-track';
        var fill = document.createElement('span');
        fill.className = 'gta-fill';
        fill.style.background = ch.color;
        track.appendChild(fill);
        btn.appendChild(name);
        btn.appendChild(sub);
        btn.appendChild(track);
        btn.addEventListener('pointerenter', function () {
          focusId = id;
          paint();
        });
        btn.addEventListener('click', function () {
          focusId = id;
          if (id === activeId) close();
          else pick(id);
        });
        sliceEls[id] = btn;
        fillEls[id] = fill;
        ring.appendChild(btn);
      })(IDS[i], i);
    }

    var hint = document.createElement('p');
    hint.className = 'gta-hint';
    hint.textContent = 'The camera pulls out, then comes back in on his spot.';
    card.appendChild(title);
    card.appendChild(note);
    card.appendChild(ring);
    card.appendChild(hint);
    root.appendChild(card);
    parent.appendChild(root);
    wheelEl = root;
    paint();
    return root;
  }

  function mountHud(parent) {
    if (!canDom() || !parent) return null;
    ensureStyle();
    if (hudEl) return hudEl;
    var box = document.createElement('div');
    box.id = 'gtaAbility';
    var name = document.createElement('span');
    var track = document.createElement('span');
    track.className = 'gta-track';
    var fill = document.createElement('span');
    fill.className = 'gta-fill';
    track.appendChild(fill);
    box.appendChild(name);
    box.appendChild(track);
    parent.appendChild(box);
    hudEl = box;
    hudNameEl = name;
    hudFillEl = fill;
    paint();
    return box;
  }

  function boot(opts) {
    opts = opts || {};
    if (opts.camera) {
      cam = opts.camera;
      if (typeof cam.fov === 'number' && isFinite(cam.fov)) baseFov = cam.fov;
    }
    if (typeof opts.onHandoff === 'function') onHandoff = opts.onHandoff;
    if (typeof opts.onSwitch === 'function') onSwitch = opts.onSwitch;
    if (opts.mount !== false && canDom()) {
      var parent = opts.parent || document.body;
      mount(parent);
      var hudParent = opts.hud;
      if (!hudParent && document.getElementById) hudParent = document.getElementById('hud');
      if (!hudParent) hudParent = parent;
      mountHud(hudParent);
    }
    return api;
  }

  function roster() {
    var out = [];
    var i;
    for (i = 0; i < IDS.length; i++) out.push(pub(IDS[i]));
    return out;
  }

  function get(id) { return pub(id); }

  function active() { return activeId; }

  function spot(id) {
    var ch = chars[id];
    return ch ? copySpot(ch.spot) : null;
  }

  function spots() {
    return { jj: spot('jj'), damien: spot('damien'), lucky: spot('lucky') };
  }

  function noteSpot(id, next) {
    var ch = chars[id];
    if (!ch || !next || !finite(next.x) || !finite(next.z)) return false;
    if (zoom && (id === zoom.fromId || id === zoom.toId)) return false;
    ch.spot.x = next.x;
    ch.spot.z = next.z;
    if (finite(next.y)) ch.spot.y = next.y;
    if (finite(next.yaw)) ch.spot.yaw = next.yaw;
    return true;
  }

  function followPose(id) {
    var ch = chars[id];
    return ch ? followOf(ch.spot) : null;
  }

  function open() {
    if (zoom) return false;
    wheelOpen = true;
    focusId = activeId;
    showWheel(true);
    paint();
    return true;
  }

  function close() {
    wheelOpen = false;
    showWheel(false);
    return true;
  }

  function toggle() {
    return wheelOpen ? close() : open();
  }

  function isOpen() { return wheelOpen; }

  function focus() { return focusId; }

  function cycle(dir) {
    var stepDir = dir < 0 ? -1 : 1;
    var i = indexOfId(focusId);
    if (i < 0) i = 0;
    focusId = IDS[(i + stepDir + IDS.length) % IDS.length];
    paint();
    return focusId;
  }

  function confirm() {
    if (focusId === activeId) {
      close();
      return false;
    }
    return pick(focusId);
  }

  function pick(id, fromSpot) {
    if (zoom || !chars[id]) return false;
    if (id === activeId) {
      close();
      return false;
    }
    if (fromSpot) noteSpot(activeId, fromSpot);
    zoom = {
      fromId: activeId,
      toId: id,
      from: copySpot(chars[activeId].spot),
      to: copySpot(chars[id].spot),
      phase: 'out',
      t: 0,
      handed: false
    };
    close();
    return true;
  }

  function hold(on) { latch = !!on; }

  function trigger() { latch = true; }

  function release() { latch = false; }

  function meter(id) {
    var ch = chars[id];
    return ch ? ch.meter : null;
  }

  function meters() {
    return { jj: chars.jj.meter, damien: chars.damien.meter, lucky: chars.lucky.meter };
  }

  function mods() { return copyMods(lastMods); }

  function switching() { return !!zoom; }

  function step(dt, ctx) {
    if (stepping) return lastResult;
    stepping = true;
    try {
      if (!finite(dt) || dt < 0) dt = 0;
      ctx = ctx || {};
      var ev = advance(dt);
      if (!ev.switching && !ev.arrived && finite(ctx.x) && finite(ctx.z)) rememberLive(ctx);
      var ch = chars[activeId];
      var on = false;
      if (!ev.switching && !ev.arrived) on = updateMeter(ch, dt, ctx);
      abilityOn = on;
      lastMods = modsFor(ch, on);
      if (ev.pose && cam) applyPose(cam, ev.pose);
      paint();
      var result = {
        id: ch.id,
        name: ch.name,
        ability: ch.ability,
        abilityName: ch.abilityName,
        meter: ch.meter,
        abilityOn: on,
        timeScale: lastMods.timeScale,
        damageTaken: lastMods.damageTaken,
        meleeDamage: lastMods.meleeDamage,
        gunDamage: lastMods.gunDamage,
        switching: ev.switching,
        phase: ev.phase,
        handoff: ev.handoff,
        arrived: ev.arrived,
        to: ev.to,
        spot: copySpot(ch.spot),
        camera: ev.pose ? copyPose(ev.pose) : null,
        shared: shared()
      };
      lastResult = result;
      if (ev.handoff && onHandoff) onHandoff(ch.id, copySpot(ch.spot));
      if (ev.arrived && onSwitch) onSwitch(ch.id, copySpot(ch.spot));
      return result;
    } finally {
      stepping = false;
    }
  }

  var api = {
    boot: boot,
    roster: roster,
    get: get,
    active: active,
    spot: spot,
    spots: spots,
    noteSpot: noteSpot,
    followPose: followPose,
    open: open,
    close: close,
    toggle: toggle,
    isOpen: isOpen,
    focus: focus,
    cycle: cycle,
    confirm: confirm,
    pick: pick,
    hold: hold,
    trigger: trigger,
    release: release,
    meter: meter,
    meters: meters,
    mods: mods,
    step: step,
    shared: shared,
    mount: mount,
    mountHud: mountHud,
    switching: switching
  };

  window.GtaCharacters = api;
})();
