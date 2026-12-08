/**
 * 坐标距离兜底：只在文件没有设备声明的总距离时使用。
 *
 * 注意：GPS 轨迹可能被简化、暂停点会被拉直线，算出来通常偏低。
 * 所以结果必须标注「坐标估算」，不能冒充设备距离。
 */
export interface GeoPoint {
  lat: number
  lon: number
}

const EARTH_R = 6371000

function rad(deg: number): number {
  return (deg * Math.PI) / 180
}

export function haversineM(a: GeoPoint, b: GeoPoint): number {
  const dLat = rad(b.lat - a.lat)
  const dLon = rad(b.lon - a.lon)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function distanceFromPositions(points: GeoPoint[]): number {
  let total = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!
    const b = points[i]!
    if (![a.lat, a.lon, b.lat, b.lon].every((v) => Number.isFinite(v))) continue
    total += haversineM(a, b)
  }
  return total
}
