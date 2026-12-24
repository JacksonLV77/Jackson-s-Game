/*
 * JJ for Crime City.
 * Classic script. Expects THREE and GameCharacters.
 * Public API: window.GameHeroes.build('jj')
 */
(function () {
  'use strict';

  function build() {
    var hero = window.GameCharacters.buildJJ();
    hero.name = 'jj';
    return hero;
  }

  window.GameHeroes = { build: build };
})();
