import * as THREE from 'three'
import { COLORS } from '@/src/config/constants'

/**
 * Classic folded-newspaper origami boat geometry:
 * Length 1.6 m along +X, beam ~0.68 m along Z, sail peak height 0.80 m along Y.
 * ~44 flat-shaded triangles with crisp origami silhouette.
 */
export function createPaperBoatGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry()

  // Key vertices in meters (Y=0 near lower hull keel, waterline around y=0.06)
  const bow: [number, number, number] = [0.8, 0.34, 0]
  const stern: [number, number, number] = [-0.8, 0.34, 0]
  const keelF: [number, number, number] = [0.46, -0.05, 0]
  const keelB: [number, number, number] = [-0.46, -0.05, 0]

  // Mid hull rim (gunwales) + outer folded brim flaps
  const gunR: [number, number, number] = [0.0, 0.24, 0.32]
  const gunL: [number, number, number] = [0.0, 0.24, -0.32]
  const brimFR: [number, number, number] = [0.34, 0.28, 0.24]
  const brimBR: [number, number, number] = [-0.34, 0.28, 0.24]
  const brimFL: [number, number, number] = [0.34, 0.28, -0.24]
  const brimBL: [number, number, number] = [-0.34, 0.28, -0.24]

  // Inner deck & central triangular sail fin
  const sailF: [number, number, number] = [0.32, 0.14, 0]
  const sailB: [number, number, number] = [-0.32, 0.14, 0]
  const sailBaseR: [number, number, number] = [0.0, 0.14, 0.12]
  const sailBaseL: [number, number, number] = [0.0, 0.14, -0.12]
  const peak: [number, number, number] = [-0.02, 0.8, 0]

  const pos: number[] = []
  const tri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
  ) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2])
  }

  // Starboard lower hull + outer brim
  tri(bow, keelF, brimFR)
  tri(keelF, gunR, brimFR)
  tri(keelF, keelB, gunR)
  tri(keelB, brimBR, gunR)
  tri(keelB, stern, brimBR)

  // Port lower hull + outer brim
  tri(bow, brimFL, keelF)
  tri(keelF, brimFL, gunL)
  tri(keelF, gunL, keelB)
  tri(keelB, gunL, brimBL)
  tri(keelB, brimBL, stern)

  // Inner deck floor triangles
  tri(bow, brimFR, sailF)
  tri(bow, sailF, brimFL)
  tri(stern, sailB, brimBR)
  tri(stern, brimBL, sailB)
  tri(brimFR, gunR, sailBaseR)
  tri(brimFR, sailBaseR, sailF)
  tri(brimBR, sailBaseR, gunR)
  tri(brimBR, sailB, sailBaseR)
  tri(brimFL, sailBaseL, gunL)
  tri(brimFL, sailF, sailBaseL)
  tri(brimBL, gunL, sailBaseL)
  tri(brimBL, sailBaseL, sailB)

  // Central triangular sail pyramid (front/back halves for folded crispness)
  tri(sailF, sailBaseR, peak)
  tri(sailBaseR, sailB, peak)
  tri(sailB, sailBaseL, peak)
  tri(sailBaseL, sailF, peak)

  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.computeVertexNormals()
  return geo
}

/**
 * Crease line segments tracing the origami folds for subtle paper crispness.
 */
export function createBoatCreaseGeometry(): THREE.BufferGeometry {
  const segs: number[] = []
  const edge = (a: [number, number, number], b: [number, number, number]) => {
    segs.push(a[0], a[1], a[2], b[0], b[1], b[2])
  }

  const bow: [number, number, number] = [0.8, 0.342, 0]
  const stern: [number, number, number] = [-0.8, 0.342, 0]
  const gunR: [number, number, number] = [0.0, 0.242, 0.322]
  const gunL: [number, number, number] = [0.0, 0.242, -0.322]
  const sailF: [number, number, number] = [0.32, 0.142, 0]
  const sailB: [number, number, number] = [-0.32, 0.142, 0]
  const peak: [number, number, number] = [-0.02, 0.803, 0]

  edge(bow, gunR)
  edge(gunR, stern)
  edge(bow, gunL)
  edge(gunL, stern)
  edge(sailF, peak)
  edge(sailB, peak)
  edge([0, 0.142, 0.122], peak)
  edge([0, 0.142, -0.122], peak)

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3))
  return geo
}

/**
 * Flat folded octagonal paper square for Shallows tier tokens.
 */
export function createFoldedSquareGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CircleGeometry(0.32, 8)
  geo.rotateX(-Math.PI / 2)
  return geo
}

/**
 * Generates a tileable 512² paper fibre tangent-space normal map on CPU once.
 */
export function createPaperNormalTexture(): THREE.CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const img = ctx.createImageData(size, size)
    const d = img.data
    let seed = 1337
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < size * size; i++) {
      const gx = (rand() - 0.5) * 0.22
      const gy = (rand() - 0.5) * 0.22
      const p = i * 4
      d[p] = Math.round((gx * 0.5 + 0.5) * 255)
      d[p + 1] = Math.round((gy * 0.5 + 0.5) * 255)
      d[p + 2] = 248
      d[p + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(3, 3)
  return tex
}

/**
 * Draws the Sail printed-ink decal onto a 1024² canvas (§10.2).
 */
export function drawSailDecal(
  canvas: HTMLCanvasElement,
  symbol: string,
  shareDisplay: string,
  interFamily: string,
  serifFamily: string,
) {
  canvas.width = 1024
  canvas.height = 1024
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.clearRect(0, 0, 1024, 1024)
  ctx.save()
  ctx.translate(512, 540)
  ctx.rotate((-3 * Math.PI) / 180)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'rgba(17, 17, 17, 0.88)'
  ctx.font = `800 138px ${interFamily}`
  ctx.fillText(symbol.slice(0, 8), 0, -68)

  ctx.fillStyle = 'rgba(17, 17, 17, 0.72)'
  ctx.font = `400 116px ${serifFamily}`
  ctx.fillText(shareDisplay, 0, 74)

  // Faint printed stamp line
  ctx.strokeStyle = COLORS.rule
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(-180, 14)
  ctx.lineTo(180, 14)
  ctx.stroke()

  ctx.restore()
}
