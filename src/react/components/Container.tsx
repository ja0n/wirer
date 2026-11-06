import React from 'react';
import Wirer from '../../Wirer';
import { NodeList, Connections } from './index'
import { classNames } from '../../utils/dom';

export const WirerContext = React.createContext<Wirer>(null);

interface Props {
  width?: number;
  height?: number;
  gridSize?: number;
  gridColor?: string;
  backgroundColor?: string;
  className?: string;
  onLoad?: (canvas?: Wirer) => void;
  renderNode?: () => JSX.Element;
}

export default class Container extends React.Component<Props> {
  canvas?: Wirer;

  static defaultProps = {
    width: 800,
    height: 600,
    gridSize: '20',
    onLoad: null,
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

  buildUp (ref) {
    if (!ref)
      return null;

    if (this.canvas)
      return null;

    const { width, height, gridSize, gridColor, backgroundColor } = this.props;
    const canvas = new Wirer({ width, height });
    canvas.render.loadContainer(ref);
    canvas.render.react = this;
    canvas.render.gridColor = gridColor;
    canvas.render.backgroundColor = backgroundColor;
    canvas.render.gridSize = gridSize;
    ref.wrapper = canvas;
    this.canvas = canvas;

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
              {canvas && (
                <>
                  <NodeList
                    nodes={canvas.nodes}
                    renderNode={props.renderNode}
                    offset={canvas.render.offset}
                    zoom={canvas.render.zoom}
                  />
                  <Connections
                    canvas={canvas}
                    connections={canvas.render.getConnections()}
                    offset={canvas.render.offset}
                    zoom={canvas.render.zoom}
                  />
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

  