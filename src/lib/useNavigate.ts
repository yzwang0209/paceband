import type { Route } from './router'

/** 在组件里便捷导航（不依赖 props 透传） */
export function useNavigate() {
  return (route: Route) => {
    const map: Record<Route['name'], string> = {
      today: '#/',
      load: '#/load',
      records: '#/records',
      about: '#/about',
      workout: '#/',
    }
    window.location.hash = route.name === 'workout' ? `#/workout/${route.id}` : map[route.name]
  }
}
