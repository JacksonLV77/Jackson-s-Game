/*
 * Playable characters for Crime City.
 * Classic script. Expects THREE, GameCharacters, and window.HERO_HEAD_PNG.
 * Public API: window.GameHeroes.build('face' | 'cj')
 * The photo head is a flat cutout on the face character. Nothing is stored remotely.
 */
(function () {
  'use strict';

  function attachPhoto(jack) {
    var head = jack.getObjectByName('head');
    if (!head || !window.THREE) return;
    var i;
    for (i = 0; i < head.children.length; i++) head.children[i].visible = false;

    var img = new Image();
    var tex = new window.THREE.Texture(img);
    tex.magFilter = window.THREE.NearestFilter;
    tex.minFilter = window.THREE.NearestFilter;
    tex.generateMipmaps = false;
    img.onload = function () { tex.needsUpdate = true; };
    img.src = window.HERO_HEAD_PNG || '';
    if (img.complete && img.naturalWidth) tex.needsUpdate = true;

    var mat = new window.THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.5,
      side: window.THREE.FrontSide,
      depthWrite: true
    });
    var plane = new window.THREE.Mesh(new window.THREE.PlaneGeometry(0.38, 0.5), mat);
    plane.name = 'photoHead';
    plane.position.set(0.01, 0.16, 0.16);
    head.add(plane);

    var skin = new window.THREE.MeshLambertMaterial({ color: 0x6b3e26 });
    var skull = new window.THREE.Mesh(new window.THREE.SphereGeometry(0.15, 16, 12), skin);
    skull.position.set(0, 0.16, -0.02);
    head.add(skull);
    var hair = new window.THREE.Mesh(
      new window.THREE.SphereGeometry(0.155, 12, 8),
      new window.THREE.MeshLambertMaterial({ color: 0x2a2118 })
    );
    hair.position.set(0, 0.23, -0.03);
    hair.scale.set(1.05, 0.55, 0.9);
    head.add(hair);
  }

  function build(which) {
    if (which === 'cj') return window.GameCharacters.buildCJ();
    var face = window.GameCharacters.buildWebJack();
    attachPhoto(face);
    face.name = 'face';
    return face;
  }

  window.GameHeroes = { build: build };
})();
