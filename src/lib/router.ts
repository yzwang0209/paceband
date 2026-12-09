/** Hash 路由：纯前端静态部署，刷新不 404 */
import { useEffect, useState } from 'react'

export type ZoneKey = 'low' | 'mid' | 'high'

export type Route =
  | { name: 'today' }
  | { name: 'load' }
  | { name: 'records'; zone?: ZoneKey }
  | { name: 'workout'; id: string }
  | { name: 'about' }

export const ROUTE_PATH = {
  today: '#/',
  load: '#/load',
  records: '#/records',
  about: '#/about',
}

export function routeHref(route: Route): string {
  switch (route.name) {
    case 'load':
      return ROUTE_PATH.load
    case 'records':
      return route.zone ? `${ROUTE_PATH.records}?zone=${route.zone}` : ROUTE_PATH.records
    case 'about':
      return ROUTE_PATH.about
    case 'workout':
      return `#/workout/${route.id}`
    default:
      return ROUTE_PATH.today
  }
}

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#\/?/, '').replace(/\/$/, '')
  const [h, query] = raw.split('?')
  if (h === '' || h === 'today' || h === undefined) return { name: 'today' }
  if (h === 'load') return { name: 'load' }
  if (h === 'records') {
    const zone = new URLSearchParams(query ?? '').get('zone')
    return zone === 'low' || zone === 'mid' || zone === 'high'
      ? { name: 'records', zone }
      : { name: 'records' }
  }
  if (h === 'about') return { name: 'about' }
  const m = h.match(/^workout\/(.+)$/)
  if (m) return { name: 'workout', id: decodeURIComponent(m[1]!) }
  return { name: 'today' }
}

export function useRoute(): [Route, (r: Route) => void] {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash))

  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  const navigate = (r: Route) => {
    const href = routeHref(r)
    if (window.location.hash === href) {
      setRoute(r)
      return
    }
    window.location.hash = href
  }

  return [route, navigate]
}
