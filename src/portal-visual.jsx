import React from 'react'
import { brandStyle, screenProject } from './tracker.jsx'
import { useAppearance } from './appearance.js'
import { themeRatio } from './model.js'

export function usePortalVisual(project, screen) {
  const p = screenProject(project, screen)
  const visual = useAppearance(p, screen, brandStyle(p))
  const paint = visual.style
  paint['--pass-on'] = themeRatio(paint['--accent']) >= 4.5 ? 'white' : '#101321'
  if (!p.motion) visual['data-reduce'] = 'yes'
  return visual
}
export function PortalFrame({ project, children }) {
  const visual = usePortalVisual(project, 'Sign in')
  return (
    <div
      {...visual}
      className={
        'afPortalFrame entry ' + project.mode + ' ' + project.buttons + (project.motion ? '' : ' still')
      }
    >
      <div className="hubPage stack afClaim gate">
        <strong className="afPortalName">{project.title}</strong>
        {children}
      </div>
    </div>
  )
}
