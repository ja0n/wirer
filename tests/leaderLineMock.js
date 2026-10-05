// jsdom has no SVG geometry, so the real leader-line cannot draw in tests
module.exports = class LeaderLine {
  static pointAnchor = (element, point) => ({ element, point });

  constructor (options) {
    this.svg = options.svg;
    this.svg.classList.add('leader-line');
  }

  getProps () { return { svg: this.svg }; }
  setOptions () {}
  position () {}
  remove () { this.svg.classList.remove('leader-line'); }
};
