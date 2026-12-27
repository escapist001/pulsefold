import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { locate, padAngle, radius, pitch, playKey, type WheelState, type Wheel } from './radial.ts'

// Все размеры в координатах разметки 600 × 600. Клавиши моделируются один раз
// для каждого радиуса, затем повторяются вокруг оси механизма.
function keyShape(r: number, light: boolean) {
  const s = new T.Shape()
  const inside = r - 14,
    outside = r + 14
  const a = pitch / 2 - 3 / r
  const ai = pitch / 2 - 3 / inside
  const ao = pitch / 2 - 3 / outside
  const b = 2.8
  s.absarc(0, 0, outside, -ao + b / outside, ao - b / outside, false)
  s.quadraticCurveTo(
    outside * Math.cos(ao),
    outside * Math.sin(ao),
    (outside - b) * Math.cos(a),
    (outside - b) * Math.sin(a),
  )
  s.lineTo((inside + b) * Math.cos(a), (inside + b) * Math.sin(a))
  s.quadraticCurveTo(
    inside * Math.cos(ai),
    inside * Math.sin(ai),
    inside * Math.cos(ai - b / inside),
    inside * Math.sin(ai - b / inside),
  )
  s.absarc(0, 0, inside, ai - b / inside, -ai + b / inside, true)
  s.quadraticCurveTo(
    inside * Math.cos(ai),
    -inside * Math.sin(ai),
    (inside + b) * Math.cos(a),
    -(inside + b) * Math.sin(a),
  )
  s.lineTo((outside - b) * Math.cos(a), -(outside - b) * Math.sin(a))
  s.quadraticCurveTo(
    outside * Math.cos(ao),
    -outside * Math.sin(ao),
    outside * Math.cos(ao - b / outside),
    -outside * Math.sin(ao - b / outside),
  )
  s.closePath()
  const geometry = new T.ExtrudeGeometry(s, {
    depth: 5,
    bevelThickness: 2.6,
    bevelSize: 1.85,
    bevelSegments: light ? 2 : 5,
    curveSegments: light ? 4 : 12,
  })
  // Плавная выпуклость лицевой стороны даёт блик на покатых гранях каждой клавиши.
  const p = geometry.attributes.position
  const normal = geometry.attributes.normal
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i)
    const radial = Math.hypot(x, y) - r
    const side = Math.atan2(y, x) / a
    if (p.getZ(i) > 5) {
      p.setZ(i, p.getZ(i) - 0.006 * radial * radial - 0.9 * side * side)
      if (normal.getZ(i) > 0.99) {
        const n = new T.Vector3(radial * 0.016, side * 0.13, 1).normalize()
        normal.setXYZ(i, n.x, n.y, n.z)
      }
    }
  }
  return geometry
}

function scaleTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const ctx = canvas.getContext('2d')!
  ctx.scale(2048 / 600, 2048 / 600)
  ctx.translate(300, 300)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  for (let i = 0; i < 128; i++) {
    const a = (i * Math.PI) / 64
    ctx.save()
    ctx.rotate(a)
    ctx.fillStyle = i % 8 ? '#737674' : '#272927'
    ctx.fillRect(i % 8 ? -0.5 : -1, -272, i % 8 ? 1 : 2, i % 8 === 0 ? 8 : i % 4 === 0 ? 6 : 3)
    ctx.restore()
    if (i % 8 === 0) {
      ctx.font = i % 32 === 0 ? '800 15px monospace' : '600 13px monospace'
      ctx.fillStyle = i % 32 === 0 ? '#151618' : '#545758'
      ctx.fillText(String(i / 8 + 1).padStart(2, '0'), 284 * Math.sin(a), -284 * Math.cos(a) + 1)
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

export function createWheel(canvas: HTMLCanvasElement, onLoss: () => void): Wheel {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true })
  if (!gl) throw new Error('No WebGL')
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-300, 300, 300, -300, 1, 2000)
  camera.position.z = 1050
  camera.updateMatrixWorld()
  // Виртуальная видеокарта выполняет шейдеры на процессоре. Дорогие отражения
  // в этом случае мешают даже клику по клавише. Сохраняем геометрию, наклон
  // и раздвижение колец, но заменяем отражение помещения простым бликом.
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const software =
    !!info &&
    /swiftshader|llvmpipe|software rasterizer|softpipe|microsoft basic render/i.test(
      String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)),
    )
  let reflection: T.WebGLRenderTarget | undefined
  if (!software) {
    const env = new T.PMREMGenerator(renderer)
    const room = new RoomEnvironment()
    reflection = env.fromScene(room, 0.04)
    scene.environment = reflection.texture
    scene.environmentIntensity = 0.29
    room.dispose()
    env.dispose()
  }
  const deck = new T.Group()
  scene.add(deck)
  const keyLight = new T.DirectionalLight(0xfffbf6, 2.4)
  keyLight.position.set(-310, 500, 340)
  const edgeLight = new T.DirectionalLight(0xe4eeff, 0.51)
  edgeLight.position.set(420, -105, 110)
  const strip = new T.PointLight(0xf4f8ff, 40000, 1200, 2)
  strip.position.set(-185, 260, 235)
  const bounce = new T.DirectionalLight(0xc9d8f8, 0)
  bounce.position.set(45, -365, 160)
  scene.add(keyLight, edgeLight, strip, bounce, new T.HemisphereLight(0xffffff, 0x939ba8, 0.37))
  type Finish = T.MeshStandardMaterial | T.MeshPhongMaterial
  const matte = (color: string, metalness = 0, roughness = 0.5): Finish =>
    software
      ? new T.MeshPhongMaterial({ color, shininess: Math.round(75 * (1 - roughness)), specular: 0x202020 })
      : new T.MeshStandardMaterial({ color, metalness, roughness })
  const black = matte('#09090c', 0.75, 0.7)
  const steel = matte('#b1b5b7', 0.78, 0.24)
  const graphite = matte('#45474a', 0.58, 0.42)
  const etched = matte('#d5d5d2', 0.58, 0.42)
  const center = matte('#ededee', 0.41, 0.4)
  const maps = new Set<T.Texture>()
  const scale = scaleTexture()
  maps.add(scale)
  let dead = false,
    frame = 0,
    oldTime = 0
  let latest: WheelState | undefined
  function draw() {
    if (!frame && !dead) frame = requestAnimationFrame(animate)
  }
  const loader = new T.TextureLoader()
  // Полные карты загружаются после первого кадра. На небольших экранах
  // достаточно их уменьшенных копий, так мы бережём память видеочипа.
  const coarse =
    software || matchMedia('(max-width: 760px)').matches || renderer.capabilities.maxTextureSize < 4096
  function mapTo(name: string, material: Finish) {
    function load(high: boolean) {
      loader.load(import.meta.env.BASE_URL + name + (high ? '-4k' : '') + '.webp', (texture) => {
        if (dead) {
          texture.dispose()
          return
        }
        texture.colorSpace = T.SRGBColorSpace
        if (material.map) {
          maps.delete(material.map)
          material.map.dispose()
        }
        material.map = texture
        material.needsUpdate = true
        maps.add(texture)
        draw()
        if (!high && !coarse) load(true)
      })
    }
    load(false)
  }
  mapTo('spun', center)
  mapTo('alloy', etched)
  // Профиль корпуса с закруглениями и уступами. Планарная развёртка оставляет
  // на верхней крышке цельный рисунок металла без шва на двенадцати часах.
  function lathe(profile: number[][], material: T.Material, parent: T.Object3D = deck) {
    const geo = new T.LatheGeometry(
      profile.map(([r, z]) => new T.Vector2(r, z)),
      software ? 96 : 192,
    )
    geo.rotateX(Math.PI / 2)
    const p = geo.attributes.position,
      uv = geo.attributes.uv
    const diameter = 2 * Math.max(...profile.map((point) => point[0]))
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / diameter, 0.5 + p.getY(i) / diameter)
    const mesh = new T.Mesh(geo, material)
    parent.add(mesh)
    return mesh
  }
  lathe(
    [
      [0, -31],
      [285, -31],
      [293, -29],
      [297, -24],
      [298, -20],
      [298, -10],
      [296, -7],
      [0, -7],
    ],
    graphite,
  )
  lathe(
    [
      [295, -17],
      [298, -16],
      [298.6, -15],
      [298.6, -12],
      [298, -11],
      [295, -10],
    ],
    black,
  )
  lathe(
    [
      [257, -11],
      [296, -10],
      [298, -8],
      [298, -6],
      [297, -4],
      [295, -2],
      [293, -1],
      [261, -1],
      [259, -3],
      [258, -7],
    ],
    etched,
  )
  lathe(
    [
      [0, -8],
      [260, -8],
      [261, -2],
      [260, 0],
      [259, 1],
      [255, 1],
      [254, -2],
      [0, -2],
    ],
    black,
  )
  lathe(
    [
      [260, -1],
      [259, 1],
      [258, 2],
      [257, 0.8],
      [255, 0],
    ],
    steel,
  )
  lathe(
    [
      [263, -0.6],
      [296, -0.6],
    ],
    new T.MeshBasicMaterial({ map: scale, transparent: true, side: T.DoubleSide, depthWrite: false }),
  )
  const cellMeshes: T.Mesh<T.ExtrudeGeometry, Finish>[] = []
  const carriers: T.Group[] = []
  const backing = matte('#606266', 0.5, 0.4)
  const lip = matte('#30343b', 0.42, 0.51)
  // Стойки видны только в разнесённом виде. Все экземпляры делят один вызов отрисовки.
  const pins = new T.InstancedMesh(new T.CylinderGeometry(2.4, 2.4, 1, 16), steel, 5 * 12)
  pins.frustumCulled = false
  deck.add(pins)
  const pin = new T.Object3D()
  pin.rotation.x = Math.PI / 2
  const markings: T.Mesh[] = []
  const dotGeometry = new T.CircleGeometry(3, 20)
  const dotMaterial = new T.MeshBasicMaterial({ color: '#242529' })
  const base = new T.Color('#303339'),
    light = new T.Color('#5a6065'),
    current = new T.Color('#71777b')
  const pigments = [new T.Color(), new T.Color(), new T.Color(), new T.Color(), new T.Color()]
  for (let row = 0; row < 5; row++) {
    const r = radius(row)
    const geometry = keyShape(r, software)
    // Кольцо с кнопками, держатель и световод под ним образуют одну дорожку.
    const carrier = new T.Group()
    deck.add(carrier)
    carriers.push(carrier)
    const a = r - 17,
      b = r + 17
    lathe(
      [
        [a, -20],
        [b - 3, -20],
        [b, -17],
        [b, -5],
        [b - 1, -3],
        [a + 1, -3],
        [a, -4],
        [a, -20],
      ],
      backing,
      carrier,
    )
    lathe(
      [
        [b - 2, -19],
        [b + 0.6, -16],
        [b + 0.9, -14],
        [b, -12],
      ],
      steel,
      carrier,
    )
    lathe(
      [
        [b, -7],
        [b + 0.5, -6],
        [b + 0.5, -3],
        [b - 1, -1],
        [a + 1, -1],
        [a, -3],
        [a, -7],
      ],
      lip,
      carrier,
    )
    lathe(
      [
        [b - 0.5, -12],
        [b + 0.4, -12],
        [b + 0.4, -10],
        [b, -9],
      ],
      black,
      carrier,
    )
    const lens = matte('#36383c', 0.15, 0.42)
    lens.emissiveIntensity = 0.84
    lathe(
      [
        [b, -11],
        [b + 0.6, -10.7],
        [b + 0.6, -8],
        [b, -7.8],
      ],
      lens,
      carrier,
    )
    carrier.userData.lens = lens
    for (let s = 0; s < 16; s++) {
      const a = padAngle(s)
      const pad = new T.Mesh(geometry, matte('#34363a', 0.22, 0.42))
      pad.rotation.z = a
      carrier.add(pad)
      cellMeshes.push(pad)
      const dot = new T.Mesh(dotGeometry, dotMaterial)
      dot.position.set(r, 0, 7.9)
      pad.add(dot)
      markings.push(dot)
    }
  }
  const transport = new T.Group()
  const hub = new T.Group()
  deck.add(hub)
  hub.add(transport)
  carriers.push(hub)
  lathe(
    [
      [0, -17],
      [70, -17],
      [72, -15],
      [72, 2],
      [71, 6],
      [69, 7],
      [0, 7],
    ],
    graphite,
    hub,
  )
  lathe(
    [
      [0, 6],
      [68, 6],
      [69, 7],
      [68, 8],
      [66, 9],
      [0, 9],
    ],
    black,
    hub,
  )
  lathe(
    [
      [0, -18],
      [42, -18],
      [43, -17],
      [43, -14],
      [0, -14],
    ],
    steel,
    hub,
  )
  lathe(
    [
      [0, 3],
      [62, 3],
      [64, 6],
      [64, 11],
      [63, 14],
      [61, 16],
      [0, 16],
    ],
    steel,
    transport,
  )
  lathe(
    [
      [0, 16],
      [60, 16],
      [60, 16.3],
      [59, 17],
      [0, 17],
    ],
    center,
    transport,
  )
  const stripe = matte('#ff481b', 0.12, 0.35)
  stripe.emissive.set('#fc4409')
  stripe.emissiveIntensity = 0.44
  lathe(
    [
      [55, 17.1],
      [54, 17.7],
      [52, 17.7],
      [51, 17.1],
    ],
    stripe,
    transport,
  )
  const triangle = new T.Shape()
  triangle.moveTo(-11, -17)
  triangle.quadraticCurveTo(-11, -21, -7, -19)
  triangle.lineTo(20, -2.8)
  triangle.quadraticCurveTo(25, 0, 20, 2.8)
  triangle.lineTo(-7, 19)
  triangle.quadraticCurveTo(-11, 21, -11, 17)
  triangle.closePath()
  const play = new T.Mesh(
    new T.ExtrudeGeometry(triangle, { depth: 0.8, bevelSize: 1, bevelThickness: 0.6, bevelSegments: 3 }),
    black,
  )
  play.position.z = 17.8
  const stop = new T.Mesh(new T.BoxGeometry(28, 28, 2), black)
  stop.position.z = 18
  transport.add(play, stop)
  const hand = new T.Group()
  deck.add(hand)
  const beam = new T.MeshBasicMaterial({ color: '#fff8eb', transparent: true, opacity: 0.87 })
  const needles = carriers.slice(0, 5).map((_, i) => {
    const needle = new T.Mesh(new T.PlaneGeometry(36, 2.6), beam)
    needle.position.set(radius(i), 0, 12)
    hand.add(needle)
    return needle
  })
  const tip = new T.Mesh(new T.CircleGeometry(5, 24), new T.MeshBasicMaterial({ color: '#ff4d21' }))
  tip.position.set(259, 0, 13)
  hand.add(tip)

  // Считаем анимацию по времени, а не по числу кадров. Затухание продолжается
  // с фактической глубины нажатия даже при быстром повторном касании.
  let tiltX = 0,
    tiltY = 0,
    spread = 0
  function animate(now: number) {
    frame = 0
    const state = latest
    if (!state || dead) return
    const dt = Math.min(0.05, (now - oldTime) / 1000)
    oldTime = now
    let moving = false
    function approach(v: number, t: number, speed = 20) {
      if (state!.reduced || Math.abs(t - v) < 0.008) return t
      moving = true
      return t + (v - t) * Math.exp(-speed * dt)
    }
    spread = approach(spread, state.separated ? 1 : 0, 8)
    tiltX = approach(tiltX, state.tilt ? -0.55 + state.y * 0.32 - spread * 0.38 : 0, 12)
    tiltY = approach(tiltY, state.tilt ? 0.25 + state.x * 0.52 : 0, 12)
    bounce.intensity = spread * 1.1
    deck.position.set(-25 * spread, -76 * spread, 0)
    deck.scale.setScalar(1 - 0.12 * spread)
    deck.rotation.set(tiltX, tiltY, 0)
    for (let row = 0; row < 6; row++) {
      carriers[row].position.z = spread * (30 + row * 53)
      if (row === 5) continue
      if (spread > 0.08) {
        const height = carriers[row].position.z
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6 + Math.PI / 12
          const r = radius(row)
          pin.scale.y = height
          pin.position.set(r * Math.cos(a), r * Math.sin(a), height / 2 - 3)
          pin.updateMatrix()
          pins.setMatrixAt(row * 12 + i, pin.matrix)
        }
      }
      pigments[row].set(state.pads[row * 16].color)
      carriers[row].userData.lens.emissive.copy(pigments[row])
      needles[row].position.z = 12 + carriers[row].position.z
    }
    tip.position.z = 13 + carriers[0].position.z
    pins.visible = spread > 0.08
    if (pins.visible) pins.instanceMatrix.needsUpdate = true
    const step = Math.floor(state.step)
    for (let i = 0; i < cellMeshes.length; i++) {
      const key = cellMeshes[i],
        data = state.pads[i],
        color = pigments[i >> 4]
      const m = key.material
      const power = Math.pow(data.strength, 0.76)
      const live = step === i % 16
      const hover = state.over === i
      const off = hover ? light : live ? current : base
      m.color.copy(off).lerp(color, power)
      m.emissive.copy(color).multiplyScalar(power * (live ? 0.66 : hover ? 0.44 : 0.23))
      if ('roughness' in m) m.roughness = power > 0 ? 0.32 : 0.54
      key.position.z = approach(key.position.z, state.down === i ? -4 : hover ? 1.8 : 0, 34)
      markings[i].visible = data.level === 2
    }
    stop.visible = state.playing
    play.visible = !state.playing
    transport.position.z = approach(
      transport.position.z,
      state.down === playKey ? -6 : state.over === playKey ? 1.7 : 0,
      34,
    )
    hand.visible = state.step >= 0
    hand.rotation.z = padAngle(state.reduced ? step : state.step)
    renderer.render(scene, camera)
    if (moving) draw()
  }
  function resize() {
    const size = Math.round(
      canvas.clientWidth * (software ? 1 : Math.min(Math.max(devicePixelRatio || 1, 1.75), 2.5)),
    )
    if (size > 0) {
      renderer.setSize(size, size, false)
      draw()
    }
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  canvas.addEventListener('webglcontextlost', onLoss)
  const ray = new T.Raycaster(),
    point = new T.Vector3(),
    plane = new T.Plane(new T.Vector3(0, 0, 1), -5)
  return {
    update(state) {
      latest = state
      draw()
    },
    hit(x, y) {
      if (!tiltX && !tiltY) return locate(x, y)
      ray.setFromCamera(new T.Vector2(x / 300, y / 300), camera)
      ray.ray.applyMatrix4(deck.matrixWorld.clone().invert())
      // Идём от ближайшей плоскости к дальней, чтобы можно было играть,
      // даже когда зазор между кольцами меняется во время анимации.
      for (let row = 5; row >= 0; row--) {
        plane.constant = -(carriers[row].position.z + (row === 5 ? 17 : 6))
        if (!ray.ray.intersectPlane(plane, point)) continue
        const pad = locate(point.x, point.y)
        if (pad >= 0 && pad >> 4 === row) return pad
      }
      return -1
    },
    dispose() {
      dead = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      canvas.removeEventListener('webglcontextlost', onLoss)
      const assets = new Set<T.BufferGeometry | T.Material>()
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh) {
          assets.add(obj.geometry)
          assets.add(obj.material)
        }
      })
      assets.forEach((asset) => asset.dispose())
      maps.forEach((map) => map.dispose())
      pins.dispose()
      reflection?.dispose()
      renderer.dispose()
    },
  }
}
