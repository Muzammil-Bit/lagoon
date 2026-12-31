export type Scheme = 'light' | 'dark'

const FONT = '"Geist Variable", Geist, system-ui, sans-serif'

const LIGHT = { bg: '#ffffff', node: '#ffffff', ink: '#111111', soft: '#5e5e60', outline: '#b9bdc6', line: '#868c98', group: '#f9f9fb', rule: '#e5e7eb' }
const DARK = { bg: '#161618', node: '#1e1e21', ink: '#f1f1f3', soft: '#a3a3ad', outline: '#55555e', line: '#85858f', group: '#1a1a1d', rule: '#36363c' }

/** Chart colours, in this order. Checked for colour blindness and contrast on each background. */
const SERIES = {
  light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
  dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
}

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
/** A colour laid over a background, for fills that have text on them. */
function mix(colour: string, background: string, amount: number): string {
  const under = channels(background)
  return `#${channels(colour)
    .map((c, i) => Math.round(c * amount + under[i] * (1 - amount)).toString(16).padStart(2, '0'))
    .join('')}`
}
const isPale = (hex: string) => {
  const [r, g, b] = channels(hex)
  return r * 0.299 + g * 0.587 + b * 0.114 > 140
}
const numbered = (name: string, colours: string[], from = 0) => Object.fromEntries(colours.map((c, i) => [`${name}${i + from}`, c]))

export const seriesFor = (scheme: Scheme) => SERIES[scheme]
/** Radar curves are see-through lines without text on them, so they take the full colours. */
export const radarColours = (scheme: Scheme) => numbered('cScale', SERIES[scheme])

/** Colours that only some types of diagram use. */
function chartVariables(scheme: Scheme): Record<string, unknown> {
  const c = scheme === 'dark' ? DARK : LIGHT
  const series = SERIES[scheme]
  const [blue, orange, aqua, yellow, , green, violet, red] = series
  const twelve = [...series, ...series.slice(0, 4)]
  const tint = (colour: string, amount = 0.2) => mix(colour, c.bg, scheme === 'dark' ? amount * 1.5 : amount)
  const tints = twelve.map((s) => tint(s))
  return {
    seriesColorArray: [...twelve, ...series.map((s) => tint(s))],
    plotColorArray: twelve.slice(0, 10),
    ...numbered('cScale', tints),
    ...numbered('cScaleInv', twelve),
    ...numbered('cScaleLabel', twelve.map(() => c.ink)),
    scaleLabelColor: c.ink,
    ...numbered('git', series),
    ...numbered('gitInv', series.map(() => c.ink)),
    ...numbered('gitBranchLabel', series.map((s) => (isPale(s) ? '#18181b' : '#ffffff'))),
    commitLabelColor: c.soft,
    commitLabelBackground: c.bg,
    ...numbered('pie', twelve.map((s) => mix(s, c.bg, 0.55)), 1),
    pieStrokeColor: c.bg,
    pieOuterStrokeColor: 'transparent',
    pieOpacity: 1,
    pieSectionTextColor: c.ink,
    pieLegendTextColor: c.ink,
    pieTitleTextSize: '18px',
    pieSectionTextSize: '14px',
    pieLegendTextSize: '14px',
    ...numbered('venn', series, 1),
    vennSetTextColor: c.ink,
    vennTitleTextColor: c.ink,
    rowOdd: c.node,
    rowEven: c.group,
    sectionBkgColor: c.group,
    sectionBkgColor2: c.group,
    altSectionBkgColor: c.bg,
    gridColor: c.rule,
    taskBkgColor: tint(blue),
    taskBorderColor: blue,
    activeTaskBkgColor: tint(blue, 0.4),
    activeTaskBorderColor: blue,
    doneTaskBkgColor: c.rule,
    doneTaskBorderColor: c.outline,
    critBkgColor: tint(red, 0.3),
    critBorderColor: red,
    critTextColor: c.ink,
    taskTextColor: c.ink,
    taskTextDarkColor: c.ink,
    taskTextOutsideColor: c.ink,
    todayLineColor: red,
    treeViewLabelColor: c.ink,
    treeViewLineColor: c.line,
    treeViewIconColor: c.soft,
    treeViewDescriptionColor: c.soft,
    packetStartByteColor: c.soft,
    packetEndByteColor: c.soft,
    packetLabelColor: c.ink,
    packetTitleColor: c.ink,
    packetBlockStrokeColor: c.outline,
    packetBlockFillColor: c.node,
    emTextColor: c.ink,
    emUiFill: c.node,
    emUiStroke: c.outline,
    emProcessorFill: tint(violet),
    emProcessorStroke: violet,
    emReadModelFill: tint(green),
    emReadModelStroke: green,
    emCommandFill: tint(blue),
    emCommandStroke: blue,
    emEventFill: tint(orange),
    emEventStroke: orange,
    emSwimlaneBackgroundOdd: c.group,
    emSwimlaneBackgroundStroke: c.rule,
    emSwimlaneLabelColor: c.soft,
    cynefinComplexBg: tint(green, 0.12),
    cynefinComplicatedBg: tint(blue, 0.12),
    cynefinChaoticBg: tint(red, 0.12),
    cynefinClearBg: tint(yellow, 0.12),
    cynefinConfusionBg: tint(violet, 0.16),
    cynefinCliffColor: red,
    cynefinTextColor: c.ink,
    cynefinLabelColor: c.ink,
    railroadTerminalFill: tint(aqua),
    railroadTerminalStroke: aqua,
    railroadTerminalTextColor: c.ink,
    ...numbered('kanbanColumn', twelve.map((t) => tint(t, 0.14))),
    radarGraticuleColor: c.rule,
    radarAxisColor: c.outline,
  }
}

/** Lagoon's look for a diagram that does not choose a theme itself. */
export function themeVariables(scheme: Scheme): Record<string, unknown> {
  const c = scheme === 'dark' ? DARK : LIGHT
  return {
    darkMode: scheme === 'dark',
    fontFamily: FONT,
    fontSize: '14px',
    background: c.bg,
    primaryColor: c.node,
    primaryTextColor: c.ink,
    primaryBorderColor: c.outline,
    secondaryColor: c.group,
    secondaryBorderColor: c.outline,
    secondaryTextColor: c.ink,
    tertiaryColor: c.group,
    tertiaryBorderColor: c.rule,
    tertiaryTextColor: c.ink,
    textColor: c.ink,
    mainBkg: c.node,
    nodeBorder: c.outline,
    nodeTextColor: c.ink,
    lineColor: c.line,
    arrowheadColor: c.line,
    clusterBkg: c.group,
    clusterBorder: c.rule,
    titleColor: c.soft,
    edgeLabelBackground: c.bg,
    strokeWidth: '1.5px',
    dropShadow: 'none',
    ...chartVariables(scheme),
  }
}

/** The parts of Lagoon's look that Mermaid has no setting for. They go inside the SVG, so exports match. */
export function finish(svg: string, scheme: Scheme): string {
  const c = scheme === 'dark' ? DARK : LIGHT
  const id = `#${/ id="([^"]+)"/.exec(svg)?.[1]}`
  const css = `${id}:not(.mermaid-er,.mermaid-class) .node>rect:not([rx]),${id} .cluster>rect:not([rx]){rx:8px}${id} .edgeLabel rect{stroke:none}${id} .edgeLabel text{fill:${c.soft}}` +
    // Sankey links multiply with what is behind them, which on dark paper turns them black.
    (scheme === 'dark' ? `${id}.mermaid-sankey *{mix-blend-mode:normal!important}` : '')
  return svg.replace(/^<svg[^>]*>/, (tag) => `${tag}<style>${css}</style>`)
}

function settingsIn(code: string): string {
  const front = /^\s*---\r?\n[\s\S]*?\n---/.exec(code)?.[0] ?? ''
  return front + (code.match(/%%\{[\s\S]*?\}%%/g)?.join('\n') ?? '')
}

/** Whether the code sets its own theme or colours, which then win over Lagoon's. */
export const choosesTheme = (code: string) => /["']?\btheme(Variables)?["']?\s*:/.test(settingsIn(code))

/** The paper a diagram needs behind it when it chose its own theme. */
export function paperFor(code: string): Scheme | null {
  if (!choosesTheme(code)) return null
  return /\btheme["']?\s*:\s*["']?[\w-]*dark|darkMode["']?\s*:\s*true/.test(settingsIn(code)) ? 'dark' : 'light'
}
