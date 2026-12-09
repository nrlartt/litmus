import { COLORS } from './constants'

export interface ContrastPair {
  name: string
  fg: string
  bg: string
  minRatio: number
}

export const CONTRAST_PAIRS: ContrastPair[] = [
  { name: 'report title (#111 on #FFF)', fg: COLORS.ink, bg: COLORS.paper, minRatio: 4.5 },
  { name: 'report subtitle (#3D3D3D on #FFF)', fg: COLORS.ink2, bg: COLORS.paper, minRatio: 4.5 },
  { name: 'report footer (#595959 on #FFF)', fg: COLORS.ink3, bg: COLORS.paper, minRatio: 4.5 },
  { name: 'tower pill headline (#0B1B3F on frosted #DFE7F4)', fg: '#0B1B3F', bg: '#DFE7F4', minRatio: 4.5 },
  { name: 'tower note (#33415C on frosted #DFE7F4)', fg: '#33415C', bg: '#DFE7F4', minRatio: 4.5 },
  { name: '30d up chip (#FFF on #1F7A45)', fg: COLORS.paper, bg: COLORS.up, minRatio: 4.5 },
  { name: '30d down chip (#FFF on #C2333A)', fg: COLORS.paper, bg: COLORS.down, minRatio: 4.5 },
  { name: 'boat headline (#FFF7EC on sunset zenith #2B2D5C)', fg: '#FFF7EC', bg: COLORS.sunsetZenith, minRatio: 4.5 },
  { name: 'boat shadow stats (#FFF7EC on ocean #0E3B4A)', fg: '#FFF7EC', bg: COLORS.ocean, minRatio: 4.5 },
  { name: 'surface below large (#FFF on #0F5F68)', fg: COLORS.paper, bg: COLORS.tealDeep, minRatio: 3.0 },
  { name: 'surface below small (#E6FAFA on #0F5F68)', fg: '#E6FAFA', bg: COLORS.tealDeep, minRatio: 4.5 },
  { name: 'surface pill label (#FFF on #081E22)', fg: COLORS.paper, bg: '#081E22', minRatio: 4.5 },
  { name: 'deep primary (#FFF on #06282E)', fg: COLORS.paper, bg: '#06282E', minRatio: 4.5 },
  { name: 'deep secondary (#E6FAFA on #06282E)', fg: '#E6FAFA', bg: '#06282E', minRatio: 4.5 },
  { name: 'gauge headline (#111 on #F28B82)', fg: COLORS.ink, bg: COLORS.salmon, minRatio: 4.5 },
  { name: 'gauge white highlight (#111 on #FFF)', fg: COLORS.ink, bg: COLORS.paper, minRatio: 4.5 },
  { name: 'gears headline & belt dark (#111 on #A8E6CF)', fg: COLORS.ink, bg: COLORS.mint, minRatio: 4.5 },
  { name: 'gears monitor text (#A8E6CF on #0A0A0A)', fg: COLORS.mint, bg: COLORS.stageBlack, minRatio: 4.5 },
  { name: 'gears monitor title (#FFF on #0A0A0A)', fg: COLORS.paper, bg: COLORS.stageBlack, minRatio: 4.5 },
  { name: 'belt blue item (#FFF on #2B66FA)', fg: COLORS.paper, bg: COLORS.primaryBlue, minRatio: 4.5 },
  { name: 'belt yellow item (#111 on #FFC93C)', fg: COLORS.ink, bg: COLORS.yellow, minRatio: 4.5 },
  { name: 'swarm ring label (#111 on #F7F4EC)', fg: COLORS.ink, bg: '#F7F4EC', minRatio: 4.5 },
  { name: 'signature slide (#111 on #FFF)', fg: COLORS.ink, bg: COLORS.paper, minRatio: 4.5 },
  { name: 'landing body (#C7C7C7 on #0A0A0A)', fg: '#C7C7C7', bg: COLORS.stageBlack, minRatio: 4.5 },
  { name: 'primary button (#FFF on #2B66FA)', fg: COLORS.paper, bg: COLORS.primaryBlue, minRatio: 4.5 },
]
