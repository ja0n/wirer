import LeaderLine from 'leader-line';
import React from 'react';
import _get from 'lodash/get';

// a loose end is a position inside the canvas
function toAnchor (point, canvas) {
  return point instanceof Element ? point : LeaderLine.pointAnchor(canvas, point);
}

export default class Line extends React.Component {

  static defaultProps = {
    float: false,
  }

  componentWillUnmount () {
    if (this.line) {
      this.line.remove();
      this.line = null;
      this.svg = null;
    }
  }

  setupInstance (ref) {
    if (ref) {
      this.svg = ref;
      this.shouldInitLine();
    } else {
      this.componentWillUnmount();
    }
  }

  shouldComponentUpdate (nextProps) {
    this.shouldInitLine(nextProps);

    if (this.line) {
      if (this.props.start != nextProps.start)
        this.line.start = toAnchor(nextProps.start, this.svg.ownerSVGElement);

      if (this.props.end != nextProps.end)
        this.line.end = toAnchor(nextProps.end, this.svg.ownerSVGElement);

      const options = _get(nextProps, 'options', {});
      options['size'] = nextProps.size || 4;
      this.line.setOptions(options);
      this.line.position();
      this.alignToPage();

      if (nextProps.float)
        this.svg.parentNode.appendChild(this.svg);
    }

    return false;
  }

  initLine ({ start, end, options }) {
    const startPoint = toAnchor(start, this.svg.ownerSVGElement);
    const endPoint = toAnchor(end, this.svg.ownerSVGElement);

    this.line = new LeaderLine({
      path: 'fluid',
      dash: true,
      ...options,
      start: startPoint,
      end: endPoint,
      disableViewBox: true,
      svg: this.svg
    });

    const { svg } = this.line.getProps();
    svg.leaderLine = this.line;
    svg.removeAttribute('viewBox');
    this.alignToPage();

    if (typeof(this.props.onLoad) === 'function')
      this.props.onLoad(this.line);
  }

  // leader-line draws in page coordinates, but its svg is inside the canvas
  alignToPage () {
    const { left, top } = this.svg.ownerSVGElement.getBoundingClientRect();
    this.svg.setAttribute('x', -left - window.scrollX);
    this.svg.setAttribute('y', -top - window.scrollY);
  }

  shouldInitLine (nextProps) {
    if (this.line)
      return false;

    const start = _get(nextProps, 'start', this.props.start);
    const end = _get(nextProps, 'end', this.props.end);
    const options = _get(nextProps, 'options', this.props.options);

    if (this.svg && start && end)
      this.initLine({ start, end, options });

    return true;
  }

  render() {
    return <svg ref={ ref => this.setupInstance(ref) } />;
  }
}

Line.defaultProps = {
  options: {
    path: 'fluid',
    dash: true,
    startSocket: 'right',
    endSocket: 'left',
    disableViewBox: true,
    size: 4,
  },
};
