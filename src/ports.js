import Port from './Port';

export class DataPort extends Port {

  constructor ({ ...args }) {
    super({ ...args, type: 'data' });

    if (this.direction == 'out') {
      this.maxConnections = null;
    }
    const opts = { fill: '#B8D43' };
  }
}

export class FlowPort extends Port {

  constructor ({ ...args }) {
    super({ ...args, type: 'flow' });
    this.maxConnections = 1;
    // this._el.setAttribute('fill', '#2549e4');
    const opts = { fill: '#2549e4' };
  }
}