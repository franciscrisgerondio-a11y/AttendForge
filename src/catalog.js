import {presets} from './themes.js'
import {applyPreset} from './theme-engine.js'
export const catalog=presets.map(t=>({...t,group:t.category,moving:t.cost!=='Low',mode:t.preferred,layout:t.tone}))
export function buildLook(p,t){return applyPreset(p,t.id)}
