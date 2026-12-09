import React from 'react';
import ReactDOM from 'react-dom';
import Wirer from '../../Wirer';
import { NodeList, Connections } from './index'
import { classNames } from '../../utils/dom';
import type { WirePath } from '../../wirePath';

export const WirerContext = React.createContext<Wirer>(null);
/** Whether there is an editor around the canvas, which can open functions. */
export const EditorContext = React.createContext(false);

interface Props {
  /** Shows this one instead of creating a canvas. */
  canvas?: Wirer;
  width?: number;
  height?: number;
  gridSize?: number;
  gridColor?: string;
  backgroundColor?: string;
  className?: string;
  /** The shape of the wires, `curve` by default. */
  wirePath?: WirePath;
  onLoad?: (canvas?: Wirer) => void;
  renderNode?: () => JSX.Element;
}

export default class Container extends React.Component<Props> {
  canvas?: Wirer;
  private wires = React.createRef<SVGGElement>();

  static defaultProps = {
    width: 800,
    height: 600,
    gridSize: '20',
    onLoad: null,
  }

  componentDidMount () {
    // StrictMode takes a new component down and brings it back, with the same svg
    const { render } = this.canvas;
    if (!render.react) this.connect(render._svg);

    // the first render had no svg to draw on, and the wires need the nodes of the second one
    if (!this.props.canvas) return;
    this.forceUpdate(() => {
      if (render.shouldFit) render.fit();
      render.shouldFit = false;
      this.forceUpdate();
    });
  }

  componentDidUpdate ({ width, height }: Props) {
    const { props } = this;
    if (width !== props.width || height !== props.height) this.canvas?.render.resize({ width: props.width, height: props.height });
  }

  componentWillUnmount () {
    this.canvas?.render.unloadContainer();
  }

  // measures the ports, so it renders after the nodes, but it is drawn behind them
  renderWires () {
    const { render } = this.canvas;
    const { looseWire } = render;
    const props = { canvas: this.canvas, path: this.props.wirePath, offset: render.offset, zoom: render.zoom };
    const connections = render.getConnections().filter(wire => wire !== looseWire);
    return (
      <>
        {this.wires.current && ReactDOM.createPortal(<Connections {...props} connections={connections} />, this.wires.current)}
        <Connections {...props} connections={looseWire ? [looseWire] : []} />
      </>
    );
  }

  renderMarquee () {
    const { from, to } = this.canvas.render.marquee ?? {};
    return from && (
      <rect
        className="wirer-marquee"
        x={Math.min(from.x, to.x)}
        y={Math.min(from.y, to.y)}
        width={Math.abs(from.x - to.x)}
        height={Math.abs(from.y - to.y)}
      />
    );
  }

  connect (svg) {
    const { render } = this.canvas;
    render.loadContainer(svg);
    render.react = this;
  }

  buildUp (ref) {
    if (!ref)
      return null;

    if (this.canvas)
      return null;

    const { width, height, gridSize, gridColor, backgroundColor } = this.props;
    const canvas = this.props.canvas ?? new Wirer({ width, height });
    Object.assign(canvas.render.config, { width, height });
    this.canvas = canvas;
    this.connect(ref);
    canvas.render.gridColor = gridColor;
    canvas.render.backgroundColor = backgroundColor;
    canvas.render.gridSize = gridSize;
    ref.wrapper = canvas;

    if (typeof(this.props.onLoad) == 'function')
      this.props.onLoad(canvas);
  }

  render () {
    const { canvas, props } = this;
    const themeStyles = canvas?.render.themeStyles;
    const linesStyle = {
      position: 'absolute',
      top: 0,
      left: 0,
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
    }
    return (
      <WirerContext.Provider value={this.canvas}>
        <div>
          <div className={classNames('wirer', props.className)} style={themeStyles?.wirerCanvas}>
            <svg
              className="wirer-canvas"
              style={{ ...themeStyles?.svgContent, ...canvas?.render.getGridStyle() }}
              preserveAspectRatio="xMidYMid meet"
              ref={ref => this.buildUp(ref)}
            >
              <g ref={this.wires} />
              {canvas && (
                <>
                  <NodeList
                    nodes={canvas.render.getStack()}
                    renderNode={props.renderNode}
                    offset={canvas.render.offset}
                    zoom={canvas.render.zoom}
                  />
                  {this.renderWires()}
                  {this.renderMarquee()}
                </>
              )}
            </svg>
            {canvas && props.children}
          </div>
        </div>
      </WirerContext.Provider>
    );
  }
}

  