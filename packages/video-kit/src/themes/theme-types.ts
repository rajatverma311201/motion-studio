export type AccentSlot = 'lime' | 'pink' | 'cyan' | 'yellow' | 'violet' | 'orange' | 'red';
export type ElevationStyle = 'hard' | 'soft' | 'glow' | 'none';
export type CaptionStyle = 'bar' | 'tonal' | 'outline' | 'note';
export type TitleStyle = 'slab' | 'plain' | 'pill' | 'scribble';
export type GridStyle = 'lines' | 'dots' | 'ruled';
export type SketchFill = 'hatch' | 'wash' | 'both' | 'none';
export type SketchStrokeFrom = 'accent' | 'border';
export type BackdropKind = 'paper' | 'chalkboard';

/** Accent slots are SEMANTIC slots, not literal hues: lime = positive / primary highlight, red = danger,
 *  cyan = info, yellow = warning / focus, pink = secondary highlight, violet = structure, orange = attention. */
export interface ThemeColors {
  bg: string;
  grid: string;
  surf: string;
  surf2: string;
  code: string;
  ink: string; // main text
  onAccent: string; // text drawn ON an accent-coloured fill
  border: string; // outline colour of boxes
  mute: string; // secondary text
  dim: string; // subtle lines, disabled
  brand: string; // chrome accent: HUD logo, caption label, title slab
  onBrand: string; // text on brand fill
  lime: string;
  pink: string;
  cyan: string;
  yellow: string;
  violet: string;
  orange: string;
  red: string;
  redBg: string; // tinted background for "bad" rows
  limeBg: string; // tinted background for "good" rows
}

/** Hand-drawn look of boxes and connectors. Optional: themes without it keep crisp vector shapes.
 *  All lengths are px on the 1920x1080 canvas. Geometry is deterministic: same seed, same wobble. */
export interface ThemeSketch {
  roughness: number; // max wobble of a stroke in px (0 = perfectly straight)
  passes: 1 | 2; // outline passes; 2 = the classic doubled pencil line
  seed: number; // base seed of the wobble
  strokeFrom: SketchStrokeFrom; // outline takes the accent colour or the border colour
  fill: SketchFill; // how a box is filled
  washAmount: number; // 0..1 strength of the flat colour wash
  hatchGap: number; // px between hatch lines
  hatchAlpha: number; // 0..1 hatch opacity
  dashed: [number, number]; // dash pattern of dashed outlines
  highlight: string | null; // marker-highlight colour; null = no highlighter
  highlightAlpha: number; // 0..1
}

export interface ThemeBackdropCloud {
  color: string;
  x: number; // 0..1 across the frame
  y: number; // 0..1 down the frame
  alpha: number; // opacity, 0.035 to 0.10
}

/** Painted background replacing the flat `colors.bg` fill. Rendered once, drawn as one image per frame. */
export interface ThemeBackdrop {
  kind: BackdropKind;
  centre: string; // colour in the middle
  edge: string; // colour at the corners
  speckle: number; // 0..1 grain strength
  haze: number; // 0..1 soft mottling strength
  clouds: ThemeBackdropCloud[];
  smudges: number; // chalk smudge count (chalkboard only)
}

export interface ThemeShape {
  radiusScale: number; // multiplies every radius literal (1 = today's look); values >= 100 (pills) are not scaled
  borderWidthScale: number; // multiplies border widths; 0 = no borders; otherwise never below 1.5 px
  elevation: ElevationStyle; // hard offset | soft blurred | accent glow | none
  elevationScale: number; // multiplies shadow offset / blur
  sketch?: ThemeSketch; // present = boxes and connectors are drawn by hand
}

export interface ThemeHud {
  gridSize: number; // background grid spacing (today 60)
  gridVisible: boolean;
  captionStyle: CaptionStyle;
  captionLabel: string | null; // text of the little label in the caption bar (today "NOTE"); null hides it
  titleStyle: TitleStyle;
  gridStyle?: GridStyle; // default 'lines'
  backdrop?: ThemeBackdrop; // default: flat colours.bg
}

export interface ThemeFonts {
  sans: string; // CSS font-family stack for text
  mono: string; // CSS stack for labels and code; MUST have a 0.6 em advance (the code grid depends on it)
  display: string; // titles; may equal sans
  stylesheet: string; // one Google Fonts CSS URL that loads all families used
}

export type ThemeMode = 'dark' | 'light';

/** Everything that differs between the dark and the light version of one theme. */
export interface ThemeVariant {
  colors: ThemeColors;
  shape: ThemeShape;
  hud: ThemeHud;
}

/** A design language. Both modes are mandatory; fonts are shared by both. */
export interface Theme {
  id: string; // kebab-case, equals the file name
  name: string; // "Neubrutal"
  family: string; // "neubrutal" | "shadcn" | "notebooklm" | "dev" | "editorial"
  description: string; // one sentence for the docs catalogue
  defaultMode: ThemeMode; // used when nothing else picks a mode
  fonts: ThemeFonts;
  variants: Record<ThemeMode, ThemeVariant>;
}

/** What the kit reads at call time: one theme flattened to one mode. */
export interface ResolvedTheme extends ThemeVariant {
  id: string;
  name: string;
  mode: ThemeMode;
  fonts: ThemeFonts;
}
