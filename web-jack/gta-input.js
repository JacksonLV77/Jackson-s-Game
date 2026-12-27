/*
 * GTA V control map. Replaces Crime City's play bindings.
 * Classic script. No imports.
 * Public API: window.GtaInput
 *
 * Retires the bindings in web-jack/index.html:
 *   keyboard  WASD or arrows run, Space jump, E enter, V or G bike,
 *             1-4 guns, right mouse aim, left mouse fire, C clothes,
 *             F heal, Tab pause, Q punch, R radio
 *   gamepad   sticks move, A jump, B use, X punch, Y radio, LB bike,
 *             Start pause
 *   touch     jump, punch, heal, bike, outfit, use, radio, fire
 *
 * GtaInput.onFoot[id]   actions while on foot
 * GtaInput.inCar[id]    actions while driving
 * GtaInput.pad          Standard Gamepad indexes (Xbox and PlayStation)
 * GtaInput.weapons      slots 1-8, same objects as onFoot.weapon1..weapon8
 * GtaInput.action(context, id) -> action, or null
 *   context is 'onFoot' or 'inCar'
 * GtaInput.touchIds(context) -> [{ id, action }]
 *   one entry per touch button in that mode, in map order
 *
 * Action fields:
 *   id        lookup key
 *   label     short name
 *   gesture   'hold'  active while the control is down
 *             'tap'   a short press
 *             'press' the down edge
 *   keyboard  { codes, axis } or null
 *             codes are KeyboardEvent.code values
 *             axis maps a code to { x, y } in player space:
 *             +y forward, +x right. Omitted when the key is not a direction.
 *   mouse     { name, button } or null
 *             button is MouseEvent.button: 0 left (fire), 2 right (aim)
 *   pointer   true when the action reads mouse movement
 *   wheel     1 next weapon (wheel up, WheelEvent.deltaY < 0),
 *             -1 previous (wheel down, WheelEvent.deltaY > 0), or null
 *             The sign is weapon direction, not deltaY.
 *   pad       { buttons, all, axes, xbox, play, while } or null
 *             buttons and axes are Standard Gamepad indexes.
 *             Xbox and PlayStation use the same indexes; xbox and play
 *             are the face names for those buttons.
 *             all true: every button in the list is held (a chord).
 *             all false: the single button in the list.
 *             while: another action id the pad chord needs held
 *             (flashlight is D-pad Right while aiming). Null if none.
 *   touch     button id for this context. The on-screen control uses
 *             this string as its element id.
 *   tap       id of the short-press action that shares this control, or null
 *   note      set where a sign or a shared button is easy to misread, else null
 *   slot      1-8 on weapon slots, otherwise absent
 *
 * On-foot and in-car touch ids differ when the control changes job
 * (gta-enter vs gta-exit, gta-aim vs gta-aim-car). Look, camera,
 * character wheel, and the scroll buttons keep one id.
 * Jog shares gta-sprint with sprint: hold sprints, tap jogs.
 *
 * Standard Gamepad (W3C), the indexes this map stores:
 *   0 A / Cross    1 B / Circle   2 X / Square   3 Y / Triangle
 *   4 LB / L1      5 RB / R1      6 LT / L2      7 RT / R2
 *   8 View / Create (PS4 prints Share on this button)
 *   9 Menu / Options
 *   10 L3          11 R3
 *   12 D-pad Up    13 D-pad Down  14 D-pad Left  15 D-pad Right
 *   Index 4 held is the weapon wheel on foot (LB / L1).
 *   Index 13 held is the character wheel (D-pad Down).
 *   The guide button is index 16 and is not used.
 *   LT / L2 and RT / R2 are analog (button.value). The others are pressed.
 *
 * Stick sign, Standard Gamepad:
 *   axis 0 left X    negative left,     positive right
 *   axis 1 left Y    negative forward,  positive back
 *   axis 2 right X   negative look left, positive look right
 *   axis 3 right Y   negative look up,  positive look down
 * Keyboard +y is forward, the opposite sign of axis 1.
 */
(function () {
  'use strict';

  var PAD = [
    { index: 0, xbox: 'A', play: 'Cross' },
    { index: 1, xbox: 'B', play: 'Circle' },
    { index: 2, xbox: 'X', play: 'Square' },
    { index: 3, xbox: 'Y', play: 'Triangle' },
    { index: 4, xbox: 'LB', play: 'L1' },
    { index: 5, xbox: 'RB', play: 'R1' },
    { index: 6, xbox: 'LT', play: 'L2', analog: true },
    { index: 7, xbox: 'RT', play: 'R2', analog: true },
    { index: 8, xbox: 'View', play: 'Create' },
    { index: 9, xbox: 'Menu', play: 'Options' },
    { index: 10, xbox: 'L3', play: 'L3' },
    { index: 11, xbox: 'R3', play: 'R3' },
    { index: 12, xbox: 'D-pad Up', play: 'D-pad Up' },
    { index: 13, xbox: 'D-pad Down', play: 'D-pad Down' },
    { index: 14, xbox: 'D-pad Left', play: 'D-pad Left' },
    { index: 15, xbox: 'D-pad Right', play: 'D-pad Right' }
  ];

  var AXES = [
    { index: 0, stick: 'left', name: 'Left stick X', negative: 'left', positive: 'right' },
    { index: 1, stick: 'left', name: 'Left stick Y', negative: 'forward', positive: 'back' },
    { index: 2, stick: 'right', name: 'Right stick X', negative: 'look left', positive: 'look right' },
    { index: 3, stick: 'right', name: 'Right stick Y', negative: 'look up', positive: 'look down' }
  ];

  var byIndex = [];
  var i;
  for (i = 0; i < PAD.length; i++) byIndex[PAD[i].index] = PAD[i];

  function keys(codes, axis) {
    var out = { codes: codes };
    if (axis) out.axis = axis;
    return out;
  }

  function mouse(name, button) {
    return { name: name, button: button };
  }

  function padButtons(indexes, all) {
    var xbox = [];
    var play = [];
    var n;
    for (n = 0; n < indexes.length; n++) {
      var face = byIndex[indexes[n]];
      xbox.push(face.xbox);
      play.push(face.play);
    }
    return {
      buttons: indexes.slice(),
      all: !!all,
      axes: [],
      xbox: xbox,
      play: play,
      while: null
    };
  }

  function padAxes(axes) {
    return { buttons: [], all: false, axes: axes.slice(), xbox: [], play: [], while: null };
  }

  function act(id, label, gesture, touch, spec) {
    spec = spec || {};
    spec.id = id;
    spec.label = label;
    spec.gesture = gesture;
    spec.touch = touch;
    if (!spec.keyboard) spec.keyboard = null;
    if (!spec.mouse) spec.mouse = null;
    if (spec.wheel == null) spec.wheel = null;
    if (!spec.pad) spec.pad = null;
    if (!spec.pointer) spec.pointer = false;
    if (!spec.tap) spec.tap = null;
    if (!spec.note) spec.note = null;
    return spec;
  }

  function put(table, action) {
    table[action.id] = action;
    return action;
  }

  var onFoot = {};
  var inCar = {};

  put(onFoot, act('move', 'Move', 'hold', 'gta-move', {
    keyboard: keys(['KeyW', 'KeyA', 'KeyS', 'KeyD'], {
      KeyW: { x: 0, y: 1 },
      KeyS: { x: 0, y: -1 },
      KeyA: { x: -1, y: 0 },
      KeyD: { x: 1, y: 0 }
    }),
    pad: padAxes([0, 1]),
    note: 'Keyboard +y is forward. Gamepad axis 1 is negative when the stick points forward.'
  }));

  put(onFoot, act('look', 'Look', 'hold', 'gta-look', {
    pointer: true,
    pad: padAxes([2, 3]),
    note: 'Gamepad axis 3 is negative when the stick looks up.'
  }));

  /* One Shift, A, or Cross. Hold sprints. Tap jogs. Both use gta-sprint. */
  put(onFoot, act('sprint', 'Sprint', 'hold', 'gta-sprint', {
    keyboard: keys(['ShiftLeft', 'ShiftRight']),
    pad: padButtons([0], false),
    tap: 'jog',
    note: 'Hold Shift, A, or Cross to sprint. Tap that same control to jog.'
  }));

  put(onFoot, act('jog', 'Jog', 'tap', 'gta-sprint', {
    keyboard: keys(['ShiftLeft', 'ShiftRight']),
    pad: padButtons([0], false),
    note: 'Short press of the sprint control. Same touch id as sprint.'
  }));

  put(onFoot, act('jump', 'Jump', 'press', 'gta-jump', {
    keyboard: keys(['Space']),
    pad: padButtons([2], false)
  }));

  put(onFoot, act('crouch', 'Crouch', 'press', 'gta-crouch', {
    keyboard: keys(['ControlLeft']),
    pad: padButtons([10], false)
  }));

  put(onFoot, act('cover', 'Cover', 'press', 'gta-cover', {
    keyboard: keys(['KeyQ']),
    pad: padButtons([5], false)
  }));

  put(onFoot, act('ability', 'Ability', 'press', 'gta-ability', {
    keyboard: keys(['CapsLock']),
    pad: padButtons([10, 11], true)
  }));

  /* D-pad Down held. Gamepad index 13. */
  put(onFoot, act('characterWheel', 'Character wheel', 'hold', 'gta-character', {
    keyboard: keys(['AltLeft']),
    pad: padButtons([13], false)
  }));

  put(onFoot, act('camera', 'Camera', 'press', 'gta-camera', {
    keyboard: keys(['KeyV']),
    pad: padButtons([8], false)
  }));

  put(onFoot, act('aim', 'Aim', 'hold', 'gta-aim', {
    mouse: mouse('right', 2),
    pad: padButtons([6], false)
  }));

  put(onFoot, act('fire', 'Fire', 'hold', 'gta-fire', {
    mouse: mouse('left', 0),
    pad: padButtons([7], false)
  }));

  put(onFoot, act('reload', 'Reload', 'press', 'gta-reload', {
    keyboard: keys(['KeyR']),
    pad: padButtons([1], false)
  }));

  /* LB / L1 held. Gamepad index 4. */
  put(onFoot, act('weaponWheel', 'Weapon wheel', 'hold', 'gta-weapons', {
    keyboard: keys(['Tab']),
    pad: padButtons([4], false),
    note: 'Hold. In a car LB / L1 aims the drive-by instead, so this pad button is on foot only.'
  }));

  put(onFoot, act('weaponNext', 'Next weapon', 'press', 'gta-weapon-next', {
    wheel: 1,
    pad: padButtons([15], false),
    note: 'Scroll up, or D-pad Right. While aiming, D-pad Right is the flashlight.'
  }));

  put(onFoot, act('weaponPrev', 'Previous weapon', 'press', 'gta-weapon-prev', {
    wheel: -1,
    pad: padButtons([14], false),
    note: 'Scroll down, or D-pad Left. With LT / L2 held, D-pad Left throws a grenade.'
  }));

  var WEAPONS = ['Unarmed', 'Melee', 'Shotgun', 'Heavy', 'Special', 'Pistol', 'SMG', 'Assault rifle'];
  var weapons = [];
  var w;
  for (w = 0; w < WEAPONS.length; w++) {
    var slotN = w + 1;
    weapons.push(put(onFoot, act('weapon' + slotN, WEAPONS[w], 'press', 'gta-weapon-' + slotN, {
      slot: slotN,
      keyboard: keys(['Digit' + slotN])
    })));
  }

  put(onFoot, act('grenade', 'Grenade', 'press', 'gta-grenade', {
    keyboard: keys(['KeyG']),
    pad: padButtons([6, 14], true)
  }));

  var flashlightPad = padButtons([15], false);
  flashlightPad.while = 'aim';
  put(onFoot, act('flashlight', 'Flashlight', 'press', 'gta-flashlight', {
    keyboard: keys(['KeyH']),
    pad: flashlightPad,
    note: 'Keyboard H toggles it. On a pad, D-pad Right while aim is held.'
  }));

  put(onFoot, act('enterExit', 'Enter vehicle', 'press', 'gta-enter', {
    keyboard: keys(['KeyF']),
    pad: padButtons([3], false)
  }));

  put(inCar, act('throttle', 'Accelerate', 'hold', 'gta-throttle', {
    keyboard: keys(['KeyW']),
    pad: padButtons([7], false)
  }));

  put(inCar, act('brake', 'Brake', 'hold', 'gta-brake', {
    keyboard: keys(['KeyS']),
    pad: padButtons([6], false)
  }));

  put(inCar, act('steer', 'Steer', 'hold', 'gta-steer', {
    keyboard: keys(['KeyA', 'KeyD'], {
      KeyA: { x: -1, y: 0 },
      KeyD: { x: 1, y: 0 }
    }),
    pad: padAxes([0]),
    note: 'Keyboard -x steers left. Gamepad axis 0 is negative when the stick points left.'
  }));

  put(inCar, act('look', 'Look', 'hold', 'gta-look', {
    pointer: true,
    pad: padAxes([2, 3]),
    note: 'Same touch id as on foot. Gamepad axis 3 is negative when the stick looks up.'
  }));

  put(inCar, act('handbrake', 'Handbrake', 'hold', 'gta-handbrake', {
    keyboard: keys(['Space']),
    pad: padButtons([5], false),
    note: 'RB / R1 alone. While LB / L1 is held, RB / R1 fires the drive-by instead.'
  }));

  put(inCar, act('duck', 'Duck', 'hold', 'gta-duck', {
    keyboard: keys(['KeyX']),
    pad: padButtons([0], false),
    note: 'Hold. On a pad this is A / Cross. A tap of that button is the lowrider hop.'
  }));

  put(inCar, act('horn', 'Horn', 'hold', 'gta-horn', {
    keyboard: keys(['KeyE']),
    pad: padButtons([10], false)
  }));

  put(inCar, act('radioWheel', 'Radio wheel', 'hold', 'gta-radio', {
    keyboard: keys(['KeyQ']),
    pad: padButtons([14], false)
  }));

  put(inCar, act('lowriderHop', 'Lowrider hop', 'tap', 'gta-hop', {
    keyboard: keys(['ControlLeft']),
    pad: padButtons([0], false),
    note: 'Tap Left Ctrl. On a pad, tap A / Cross. Holding that button is duck.'
  }));

  put(inCar, act('nitro', 'Nitro', 'hold', 'gta-nitro', {
    keyboard: keys(['ShiftLeft', 'ShiftRight']),
    pad: padButtons([11], false),
    note: 'Hold Shift, R3, or the NITRO touch button.'
  }));

  put(inCar, act('enterExit', 'Exit vehicle', 'press', 'gta-exit', {
    keyboard: keys(['KeyF']),
    pad: padButtons([3], false)
  }));

  put(inCar, act('camera', 'Camera', 'press', 'gta-camera', {
    keyboard: keys(['KeyV']),
    pad: padButtons([8], false)
  }));

  put(inCar, act('characterWheel', 'Character wheel', 'hold', 'gta-character', {
    keyboard: keys(['AltLeft']),
    pad: padButtons([13], false)
  }));

  put(inCar, act('aim', 'Aim', 'hold', 'gta-aim-car', {
    mouse: mouse('right', 2),
    pad: padButtons([4], false),
    note: 'Drive-by aim. Right mouse on a keyboard. LB / L1 on a pad, the on-foot weapon wheel.'
  }));

  put(inCar, act('fire', 'Fire', 'hold', 'gta-fire-car', {
    mouse: mouse('left', 0),
    pad: padButtons([4, 5], true),
    note: 'Left mouse, or LB+RB / L1+R1. RB / R1 alone is the handbrake.'
  }));

  put(inCar, act('weaponNext', 'Next weapon', 'press', 'gta-weapon-next', {
    wheel: 1,
    pad: padButtons([2], false),
    note: 'Scroll up, or X / Square. D-pad Left is the radio wheel in a car.'
  }));

  put(inCar, act('weaponPrev', 'Previous weapon', 'press', 'gta-weapon-prev', {
    wheel: -1,
    note: 'Scroll down. The pad has no separate previous-weapon button while driving.'
  }));

  function tableFor(context) {
    if (context === 'onFoot') return onFoot;
    if (context === 'inCar') return inCar;
    return null;
  }

  function action(context, id) {
    var table = tableFor(context);
    if (!table || !id || !table[id]) return null;
    return table[id];
  }

  function touchIds(context) {
    var table = tableFor(context);
    var out = [];
    var seen = {};
    var id;
    if (!table) return out;
    for (id in table) {
      if (!table.hasOwnProperty(id)) continue;
      var touch = table[id].touch;
      if (!touch || seen[touch]) continue;
      seen[touch] = true;
      out.push({ id: touch, action: id });
    }
    return out;
  }

  window.GtaInput = {
    onFoot: onFoot,
    inCar: inCar,
    pad: { buttons: PAD, axes: AXES },
    weapons: weapons,
    action: action,
    touchIds: touchIds
  };
})();
