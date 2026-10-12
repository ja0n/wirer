import type { CSSProperties } from 'react';

type StyledPart =
  | 'wirerCanvas' | 'svgContent' | 'nodeWrapper' | 'nodeContainer'
  | 'nodeHeader' | 'nodeHeaderSelected' | 'nodeHeaderName' | 'nodeHeaderDelete'
  | 'nodeInput' | 'nodeInputPadding' | 'nodeInputLabel'
  | 'nodeSection' | 'nodeSectionContent'
  | 'nodeSectionAside' | 'nodeSectionAsideLeft' | 'nodeSectionAsideRight'
  | 'nodePortContainer' | 'nodePortCircle';

/** Inline overrides on top of wirer.css. */
export type ThemeStyles = Partial<Record<StyledPart, CSSProperties>>;
