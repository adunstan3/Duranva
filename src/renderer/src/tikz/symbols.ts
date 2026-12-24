import { rasteriser } from '../export/render'
import { convertSvg } from '../import/svgShapes'
import type { SymbolParts } from './write'

/** Takes a library symbol apart by way of its drawing. */
export const symbolParts: SymbolParts = async (symbol, area) => (await convertSvg((await rasteriser.symbol(symbol)).svg, area)).elements
