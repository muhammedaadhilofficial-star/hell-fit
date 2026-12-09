import { RAIL_CROPS, RAIL_ORDER, RAIL_SIZES, railSheetUrl, type RailItem, type RailSheetName } from '../../data/rail'

const DESKTOP = { top: 270, sag: 74, gap: 121, gs: 0.455, start: 113 }
const PHONE = { top: 292, sag: 30, gap: 80, gs: 0.3, start: 46 }
const ROTATIONS = [-5, 4, -3, 6, -4, 3, -6, 4, -3, 5]
const CELL_W = 340
const SHEET_W = 1360

export interface RailOptions {
  items: RailItem[]
  onAddToCart: (slug: string, size: string) => void
  onCloseCart: () => void
  cartTarget: () => HTMLElement | null
}

interface Piece {
  i: number
  g: HTMLDivElement
  drop: HTMLDivElement
  sway: HTMLDivElement
  lift: HTMLDivElement
  side: HTMLDivElement
  front: HTMLDivElement
  tag: HTMLDivElement
  floor: HTMLDivElement
  hit: HTMLButtonElement
  sideH: number
  offset: number
  angle: number
  angVel: number
}

interface DragState {
  id: number
  x: number
  start: number
  moved: boolean
  lastX: number
  lastT: number
  v: number
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

// appendChild rather than append(): the Workers type package shadows append.
const appendAll = (parent: Node, ...children: Node[]) => {
  for (const child of children) parent.appendChild(child)
}

export class RailEngine {
  private root: HTMLElement
  private opts: RailOptions
  private items: RailItem[]

  private stage!: HTMLDivElement
  private layer!: HTMLDivElement
  private foot!: HTMLDivElement
  private hintName!: HTMLSpanElement
  private thumb!: HTMLDivElement
  private svg!: SVGSVGElement
  private pathShadow!: SVGPathElement
  private pathTube!: SVGPathElement
  private pathHighlight!: SVGPathElement

  private qv!: HTMLDivElement
  private qvImg!: HTMLDivElement
  private qvFront!: HTMLDivElement
  private qvBack!: HTMLDivElement
  private qvRod!: HTMLDivElement
  private qvInfo!: HTMLDivElement
  private qvCounter!: HTMLDivElement
  private qvName!: HTMLHeadingElement
  private qvPrice!: HTMLDivElement
  private qvFrontTab!: HTMLButtonElement
  private qvBackTab!: HTMLButtonElement
  private qvSizes!: HTMLDivElement
  private qvAdd!: HTMLButtonElement
  private qvAddLabel!: HTMLSpanElement
  private qvAddSpinner!: HTMLSpanElement
  private qvMetaName!: HTMLSpanElement
  private qvLink!: HTMLAnchorElement
  private qvClose!: HTMLButtonElement

  private pieces: Piece[] = []

  private u = 1
  private W = 0
  private isPhone = true
  private maxScroll = 0
  private target = 0
  private cur = 0
  private vel = 0
  private progress = -1

  private raf = 0
  private last = 0
  private hoverIndex = -1
  private drag: DragState | null = null
  private lastDragEnd = 0
  private lastPointerType: string = 'mouse'

  private ready = false
  private assetsReady = false
  private backReady = false
  private failsafeAt = 0
  private timers: number[] = []

  private io: IntersectionObserver | null = null
  private ro: ResizeObserver | null = null
  private visible = false
  private destroyed = false

  private qvOpen = false
  private qvIndex = 0
  private qvSize = 'S'
  private qvToken = 0
  private qvFaceLeft = 0
  private scrollQueued = false
  private adding = false
  private addTimer = 0
  private flyClones: HTMLElement[] = []

  constructor(root: HTMLElement, opts: RailOptions) {
    this.root = root
    this.opts = opts
    this.items = opts.items
  }

  /** The garment for piece `index`, resilient to a shortened rail list. */
  private itemAt(index: number): RailItem {
    const k = RAIL_ORDER[index] ?? 0
    return this.items[Math.min(k, this.items.length - 1)] ?? this.items[0]
  }

  mount() {
    this.root.innerHTML = ''
    this.build()
    this.preloadSheets()

    this.ro = new ResizeObserver(() => this.layout())
    this.ro.observe(this.stage)
    this.io = new IntersectionObserver(
      (entries) => {
        this.visible = entries.some((entry) => entry.isIntersecting)
        this.startLoop()
        if (this.visible) this.maybeReveal()
      },
      { rootMargin: '0px' },
    )
    window.addEventListener('wheel', this.onWheel, { passive: false })
    window.addEventListener('pointerdown', this.onPointerDown, { passive: true })
    window.addEventListener('pointermove', this.onPointerMove, { passive: true })
    window.addEventListener('pointerup', this.onPointerUp, { passive: true })
    window.addEventListener('pointercancel', this.onPointerUp, { passive: true })
    window.addEventListener('keydown', this.onKey)
    window.addEventListener('scroll', this.onScroll, { passive: true })
    document.addEventListener('visibilitychange', this.onVisibility)
    this.io.observe(this.root)
    this.layout()
    this.startLoop()
    this.failsafeAt = performance.now() + 2500
    const timer = window.setTimeout(() => this.maybeReveal(), 2500)
    this.timers.push(timer)
  }

  destroy() {
    this.destroyed = true
    cancelAnimationFrame(this.raf)
    this.raf = 0
    this.timers.forEach((t) => window.clearTimeout(t))
    this.timers = []
    window.clearTimeout(this.addTimer)
    this.ro?.disconnect()
    this.io?.disconnect()
    window.removeEventListener('wheel', this.onWheel)
    window.removeEventListener('pointerdown', this.onPointerDown)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
    window.removeEventListener('pointercancel', this.onPointerUp)
    window.removeEventListener('keydown', this.onKey)
    window.removeEventListener('scroll', this.onScroll)
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.flyClones.forEach((clone) => clone.remove())
    this.flyClones = []
    this.root.classList.remove('rail-ready', 'rail-phone', 'rail-qv-open')
    this.root.removeAttribute('style')
    this.root.innerHTML = ''
  }

  /* ------------------------------------------------------------------ DOM */

  private build() {
    const section = document.createElement('div')
    section.className = 'rail-stage'

    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    this.svg.setAttribute('class', 'rail-svg')
    this.svg.setAttribute('aria-hidden', 'true')
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs')
    const gradient = document.createElementNS('http://www.w3.org/2000/svg', 'linearGradient')
    gradient.setAttribute('id', 'rail-tube-gradient')
    gradient.setAttribute('gradientUnits', 'userSpaceOnUse')
    gradient.setAttribute('x1', '0')
    gradient.setAttribute('y1', '0')
    gradient.setAttribute('x2', '0')
    gradient.setAttribute('y2', '100')
    const stops: [string, string][] = [
      ['0', '#E9DCBC'],
      ['0.45', '#C2A877'],
      ['1', '#7F6743'],
    ]
    for (const [offset, color] of stops) {
      const stop = document.createElementNS('http://www.w3.org/2000/svg', 'stop')
      stop.setAttribute('offset', offset)
      stop.setAttribute('stop-color', color)
      gradient.appendChild(stop)
    }
    defs.appendChild(gradient)
    this.svg.appendChild(defs)

    this.pathShadow = this.makePath('rgba(80,60,35,.12)', null)
    this.pathTube = this.makePath(null, 'url(#rail-tube-gradient)')
    this.pathHighlight = this.makePath('rgba(255,247,226,.85)', null)
    appendAll(this.svg, this.pathShadow, this.pathTube, this.pathHighlight)
    section.appendChild(this.svg)

    this.layer = document.createElement('div')
    this.layer.className = 'rail-layer'
    section.appendChild(this.layer)

    const heading = document.createElement('h2')
    heading.textContent = 'The rail'
    heading.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;'
    section.appendChild(heading)

    for (let i = 0; i < RAIL_ORDER.length; i += 1) this.buildPiece(i)

    this.buildQuickView(section)

    this.foot = document.createElement('div')
    this.foot.className = 'rail-foot'
    const hint = document.createElement('p')
    hint.className = 'rail-hint'
    const hintDefault = document.createElement('span')
    hintDefault.className = 'rail-hint-default'
    const touchFirst =
      window.matchMedia('(hover: none), (pointer: coarse)').matches || (navigator.maxTouchPoints ?? 0) > 0
    hintDefault.textContent = touchFirst
      ? 'Tap a piece · tap again to look closer'
      : 'Hover a piece · click to look closer'
    this.hintName = document.createElement('span')
    this.hintName.className = 'rail-hint-name'
    appendAll(hint, hintDefault, this.hintName)

    const progress = document.createElement('div')
    progress.className = 'rail-progress'
    progress.setAttribute('aria-hidden', 'true')
    this.thumb = document.createElement('div')
    this.thumb.className = 'rail-thumb'
    progress.appendChild(this.thumb)

    appendAll(this.foot, hint, progress)
    section.appendChild(this.foot)

    this.root.appendChild(section)
    this.stage = section
    this.stage.addEventListener('mouseleave', this.onStageLeave)
  }

  private makePath(stroke: string | null, gradient: string | null) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('fill', 'none')
    path.setAttribute('stroke-linecap', 'round')
    if (stroke) path.setAttribute('stroke', stroke)
    if (gradient) path.setAttribute('stroke', gradient)
    return path
  }

  private buildPiece(i: number) {
    const item = this.itemAt(i)
    const g = document.createElement('div')
    g.className = 'rail-g'
    g.style.setProperty('--i', String(i))

    const drop = document.createElement('div')
    drop.className = 'rail-drop'
    const sway = document.createElement('div')
    sway.className = 'rail-sway'
    const lift = document.createElement('div')
    lift.className = 'rail-lift'

    const side = document.createElement('div')
    side.className = 'rail-face rail-face-side'
    const front = document.createElement('div')
    front.className = 'rail-face rail-face-front'

    const tag = document.createElement('div')
    tag.className = 'rail-tag'
    tag.style.setProperty('--rail-rot', `${ROTATIONS[i % ROTATIONS.length]}deg`)
    tag.textContent = `$${item.price}`

    appendAll(lift, side, front, tag)
    sway.appendChild(lift)
    drop.appendChild(sway)
    g.appendChild(drop)

    const floor = document.createElement('div')
    floor.className = 'rail-floor'
    g.appendChild(floor)

    const hit = document.createElement('button')
    hit.type = 'button'
    hit.className = 'rail-hit'
    hit.setAttribute('aria-label', `${item.name}, $${item.price}`)
    hit.addEventListener('mouseenter', () => {
      if (this.qvOpen || this.drag) return
      if (window.matchMedia('(hover: hover)').matches) this.setHover(i)
    })
    hit.addEventListener('click', () => {
      if (this.qvOpen) return
      if (performance.now() - this.lastDragEnd < 350) return
      if (this.lastPointerType === 'touch' && this.hoverIndex !== i) {
        this.setHover(i)
        return
      }
      this.openQv(i)
    })
    g.appendChild(hit)

    this.layer.appendChild(g)
    this.pieces.push({ i, g, drop, sway, lift, side, front, tag, floor, hit, sideH: 0, offset: 0, angle: 0, angVel: 0 })
  }

  private buildQuickView(stage: HTMLDivElement) {
    this.qv = document.createElement('div')
    this.qv.className = 'rail-qv'
    this.qv.setAttribute('aria-hidden', 'true')
    this.qv.setAttribute('data-tab', 'front')

    const bg = document.createElement('div')
    bg.className = 'rail-qv-bg'

    this.qvRod = document.createElement('div')
    this.qvRod.className = 'rail-qv-rod'

    this.qvImg = document.createElement('div')
    this.qvImg.className = 'rail-qv-img'
    this.qvFront = document.createElement('div')
    this.qvFront.className = 'rail-qv-face rail-qv-front'
    this.qvBack = document.createElement('div')
    this.qvBack.className = 'rail-qv-face rail-qv-back'
    appendAll(this.qvImg, this.qvFront, this.qvBack)

    this.qvInfo = document.createElement('div')
    this.qvInfo.className = 'rail-qv-info'
    let j = 0
    const item = (className: string) => {
      const el = document.createElement('div')
      el.className = `${className} rail-qv-item`
      el.style.setProperty('--j', String(j++))
      return el
    }

    this.qvCounter = item('rail-qv-counter')
    this.qvName = document.createElement('h3')
    this.qvName.className = 'rail-qv-name rail-qv-item'
    this.qvName.style.setProperty('--j', String(j++))
    this.qvPrice = item('rail-qv-price')

    const tabs = item('rail-qv-tabs')
    this.qvFrontTab = document.createElement('button')
    this.qvFrontTab.type = 'button'
    this.qvFrontTab.className = 'rail-qv-tab'
    this.qvFrontTab.textContent = 'Front'
    this.qvFrontTab.setAttribute('aria-selected', 'true')
    this.qvBackTab = document.createElement('button')
    this.qvBackTab.type = 'button'
    this.qvBackTab.className = 'rail-qv-tab'
    this.qvBackTab.textContent = 'Back'
    this.qvBackTab.setAttribute('aria-selected', 'false')
    this.qvFrontTab.addEventListener('click', () => this.setQvTab('front'))
    this.qvBackTab.addEventListener('click', () => this.setQvTab('back'))
    appendAll(tabs, this.qvFrontTab, this.qvBackTab)

    const sizeLabel = item('rail-qv-label')
    sizeLabel.textContent = 'Size'
    this.qvSizes = item('rail-qv-sizes')
    for (const size of RAIL_SIZES) {
      const pill = document.createElement('button')
      pill.type = 'button'
      pill.className = 'rail-qv-size'
      pill.textContent = size
      pill.setAttribute('aria-pressed', String(size === 'S'))
      pill.addEventListener('click', () => {
        this.qvSize = size
        this.qvSizes.querySelectorAll<HTMLButtonElement>('.rail-qv-size').forEach((btn) => {
          btn.setAttribute('aria-pressed', String(btn.textContent === size))
        })
      })
      this.qvSizes.appendChild(pill)
    }

    this.qvAdd = document.createElement('button')
    this.qvAdd.type = 'button'
    this.qvAdd.className = 'rail-qv-add rail-qv-item'
    this.qvAdd.style.setProperty('--j', String(j++))
    this.qvAddSpinner = document.createElement('span')
    this.qvAddSpinner.className = 'rail-spinner'
    this.qvAddSpinner.hidden = true
    this.qvAddLabel = document.createElement('span')
    this.qvAddLabel.textContent = 'Add to cart'
    appendAll(this.qvAdd, this.qvAddSpinner, this.qvAddLabel)
    this.qvAdd.addEventListener('click', () => this.addToCart())

    const meta = item('rail-qv-meta')
    this.qvMetaName = document.createElement('span')
    this.qvLink = document.createElement('a')
    this.qvLink.className = 'rail-qv-link'
    this.qvLink.textContent = 'View product page'
    appendAll(meta, this.qvMetaName, this.qvLink)

    appendAll(this.qvInfo, this.qvCounter, this.qvName, this.qvPrice, tabs, sizeLabel, this.qvSizes, this.qvAdd, meta)

    this.qvClose = document.createElement('button')
    this.qvClose.type = 'button'
    this.qvClose.className = 'rail-qv-close'
    this.qvClose.textContent = 'Close ×'
    this.qvClose.addEventListener('click', () => this.closeQv())

    appendAll(this.qv, bg, this.qvRod, this.qvImg, this.qvInfo, this.qvClose)
    stage.appendChild(this.qv)
  }

  /* --------------------------------------------------------------- layout */

  private layout() {
    if (this.destroyed) return
    const rect = this.stage.getBoundingClientRect()
    const w = rect.width
    const h = rect.height
    if (!w || !h) return

    this.isPhone = w <= 820
    this.u = this.isPhone ? Math.min(w / 390, h / 780) : Math.min(w / 1440, h / 900)
    this.W = w
    this.root.style.setProperty('--u', `${this.u}px`)
    this.root.classList.toggle('rail-phone', this.isPhone)

    const p = this.isPhone ? PHONE : DESKTOP
    this.maxScroll = Math.max(0, (2 * p.start + 19 * p.gap) * this.u - w)
    this.target = clamp(this.target, 0, this.maxScroll)
    this.cur = clamp(this.cur, 0, this.maxScroll)

    this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
    this.svg.setAttribute('preserveAspectRatio', 'none')
    const gradient = this.svg.querySelector('#rail-tube-gradient')
    if (gradient) gradient.setAttribute('y2', String(h))

    this.drawRail()
    this.sizePieces()

    if (this.qvOpen) this.layoutQv()
    this.progress = -1
  }

  private railY(x: number) {
    const p = this.isPhone ? PHONE : DESKTOP
    const half = this.W / 2 || 1
    const t = (x - half) / half
    return (p.top + p.sag * (1 - t * t)) * this.u
  }

  private drawRail() {
    const u = this.u
    const w = this.W
    const y0 = this.railY(0)
    const yc = 2 * this.railY(w / 2) - y0
    const path = (offset: number) => `M0 ${y0 + offset} Q ${w / 2} ${yc + offset} ${w} ${y0 + offset}`
    this.pathShadow.setAttribute('d', path(4 * u))
    this.pathShadow.setAttribute('stroke-width', String(3 * u))
    this.pathTube.setAttribute('d', path(0))
    this.pathTube.setAttribute('stroke-width', String(5.2 * u))
    this.pathHighlight.setAttribute('d', path(-1.3 * u))
    this.pathHighlight.setAttribute('stroke-width', String(1.1 * u))
  }

  private sizeFace(el: HTMLElement, sheet: RailSheetName, k: number, s: number) {
    const [y, h, hookX] = RAIL_CROPS[sheet][k]
    el.style.width = `${CELL_W * s}px`
    el.style.height = `${(h + 6) * s}px`
    el.style.left = `${-170 * s}px`
    el.style.top = '0px'
    el.style.backgroundImage = `url("${railSheetUrl(sheet)}")`
    el.style.backgroundSize = `${SHEET_W * s}px auto`
    el.style.backgroundPosition = `${-(hookX - 170) * s}px ${-y * s}px`
    el.style.backgroundRepeat = 'no-repeat'
  }

  private sizePieces() {
    const p = this.isPhone ? PHONE : DESKTOP
    const u = this.u
    const s = p.gs * u
    const floorW = 110 * (p.gs / 0.48) * u

    for (const piece of this.pieces) {
      const item = this.itemAt(piece.i)
      this.sizeFace(piece.side, 'side', item.k, s)
      this.sizeFace(piece.front, 'front', item.k, s)
      const sideH = (RAIL_CROPS.side[item.k][1] + 6) * s
      piece.sideH = sideH
      piece.floor.style.width = `${floorW}px`
      piece.floor.style.height = `${16 * u}px`
      piece.floor.style.left = `${-floorW / 2}px`
      piece.floor.style.top = `${sideH + 4 * u}px`
      piece.hit.style.width = `${p.gap * u}px`
      piece.hit.style.height = `${sideH}px`
      piece.hit.style.left = `${(-p.gap * u) / 2}px`
      piece.hit.style.top = '0px'
    }
  }

  /* --------------------------------------------------------------- physics */

  private startLoop() {
    if (this.raf || this.destroyed) return
    if (!this.visible || document.hidden) return
    this.last = 0
    this.raf = requestAnimationFrame(this.frame)
  }

  private stopLoop() {
    if (this.raf) cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  private onVisibility = () => {
    if (document.hidden) this.stopLoop()
    else if (this.visible) this.startLoop()
  }

  private onScroll = () => {
    if (!this.qvOpen) return
    if (this.scrollQueued) return
    this.scrollQueued = true
    requestAnimationFrame(() => {
      this.scrollQueued = false
      if (this.qvOpen) this.layoutQv()
    })
  }

  private frame = (now: number) => {
    if (!this.visible || document.hidden) {
      this.raf = 0
      return
    }
    this.raf = requestAnimationFrame(this.frame)
    const raw = this.last ? (now - this.last) / 16.667 : 1
    const dt = Math.min(3, Math.max(0.2, raw))
    this.last = now

    const prev = this.cur
    this.cur += (this.target - this.cur) * (1 - Math.pow(1 - 0.085, dt))
    if (Math.abs(this.target - this.cur) < 0.05) this.cur = this.target
    this.vel = (this.cur - prev) / dt

    this.updatePieces(dt)
    this.updateProgress()
  }

  private updatePieces(dt: number) {
    const p = this.isPhone ? PHONE : DESKTOP
    const u = this.u
    const targetAngle = clamp(-this.vel * 0.22, -7, 7)
    const ease = 0.16
    const springScale = p.gs / 0.48

    for (const piece of this.pieces) {
      let offsetTarget = 0
      if (this.hoverIndex >= 0 && !this.drag) {
        const d = piece.i - this.hoverIndex
        const distances = [0, 50, 24, 9, 0]
        offsetTarget = Math.sign(d) * distances[Math.min(Math.abs(d), 4)] * springScale * u
      }
      piece.offset += (offsetTarget - piece.offset) * ease

      const hookX = (p.start + piece.i * p.gap) * u - this.cur + piece.offset
      const hookY = this.railY(hookX) - 3 * u
      piece.g.style.transform = `translate3d(${hookX}px, ${hookY}px, 0)`

      piece.angVel += (targetAngle - piece.angle) * 0.05 * dt
      piece.angVel *= Math.pow(0.88, dt)
      piece.angle += piece.angVel * dt
      piece.sway.style.transform = `rotate(${piece.angle.toFixed(3)}deg)`
    }
  }

  private updateProgress() {
    const progress = this.maxScroll > 0 ? this.cur / this.maxScroll : 0
    if (Math.abs(progress - this.progress) < 0.001) return
    this.progress = progress
    this.thumb.style.setProperty('--rail-p', clamp(progress, 0, 1).toFixed(4))
  }

  /* ---------------------------------------------------------- interaction */

  private setHover(index: number) {
    if (this.hoverIndex === index) return
    const previous = this.pieces[this.hoverIndex]
    if (previous) previous.g.classList.remove('rail-hov')
    this.hoverIndex = index
    const piece = this.pieces[index]
    if (piece) {
      piece.g.classList.add('rail-hov')
      const item = this.itemAt(index)
      this.hintName.textContent = `${item.name} · $${item.price}`
      this.foot.classList.add('rail-hovering')
    } else {
      this.foot.classList.remove('rail-hovering')
    }
  }

  private onStageLeave = () => {
    if (this.drag) return
    if (window.matchMedia('(hover: hover)').matches) this.setHover(-1)
  }

  private onWheel = (event: WheelEvent) => {
    if (this.qvOpen) return
    const rect = this.stage.getBoundingClientRect()
    const inside =
      event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom
    if (!inside) return
    event.preventDefault()
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
    this.target = clamp(this.target + delta * 0.9, 0, this.maxScroll)
  }

  private onPointerDown = (event: PointerEvent) => {
    this.lastPointerType = event.pointerType
    if (this.qvOpen || !this.visible) return
    const target = event.target as HTMLElement | null
    if (target && target.closest('.rail-qv')) return
    if (!this.stage.contains(target)) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    this.drag = {
      id: event.pointerId,
      x: event.clientX,
      start: this.target,
      moved: false,
      lastX: event.clientX,
      lastT: performance.now(),
      v: 0,
    }
  }

  private onPointerMove = (event: PointerEvent) => {
    const drag = this.drag
    if (!drag || drag.id !== event.pointerId) return
    const dx = event.clientX - drag.x
    if (!drag.moved && Math.abs(dx) > 6) {
      drag.moved = true
      this.stage.classList.add('rail-dragging')
      this.setHover(-1)
    }
    if (!drag.moved) return
    this.target = clamp(drag.start - dx * 1.15, 0, this.maxScroll)
    const now = performance.now()
    const elapsed = now - drag.lastT
    if (elapsed > 0) drag.v = (event.clientX - drag.lastX) / elapsed
    drag.lastX = event.clientX
    drag.lastT = now
  }

  private onPointerUp = (event: PointerEvent) => {
    const drag = this.drag
    if (!drag || drag.id !== event.pointerId) return
    this.drag = null
    this.stage.classList.remove('rail-dragging')
    if (drag.moved) {
      this.target = clamp(this.target - drag.v * 260, 0, this.maxScroll)
      this.lastDragEnd = performance.now()
    }
  }

  private onKey = (event: KeyboardEvent) => {
    const focusedInside = this.root.contains(document.activeElement)
    const active = this.qvOpen || this.hoverIndex >= 0 || focusedInside
    if (!active) return
    if (event.key === 'Escape') {
      if (this.qvOpen) this.closeQv()
      else this.opts.onCloseCart()
      return
    }
    if (this.qvOpen) return
    const p = this.isPhone ? PHONE : DESKTOP
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      this.target = clamp(this.target + p.gap * this.u, 0, this.maxScroll)
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      this.target = clamp(this.target - p.gap * this.u, 0, this.maxScroll)
    }
  }

  /* --------------------------------------------------------------- assets */

  private preloadSheets() {
    const load = (name: RailSheetName) =>
      new Promise<void>((resolve) => {
        const img = new Image()
        img.onload = () => {
          const done = () => {
            if (name === 'back') this.backReady = true
            resolve()
          }
          if (typeof img.decode === 'function') img.decode().then(done, done)
          else done()
        }
        img.onerror = () => resolve()
        img.src = railSheetUrl(name)
      })

    Promise.all([load('side'), load('front')]).then(() => {
      this.assetsReady = true
      this.maybeReveal()
    })
    load('back').then(() => {
      if (this.qvOpen) this.syncTabs()
    })

    if (document.fonts?.ready) document.fonts.ready.then(() => this.maybeReveal()).catch(() => {})
  }

  private maybeReveal() {
    if (this.ready || this.destroyed) return
    const seen = this.visible || performance.now() >= this.failsafeAt
    if (!seen) return
    if (!this.assetsReady && performance.now() < this.failsafeAt) return
    this.ready = true
    this.root.classList.add('rail-ready')
    for (const piece of this.pieces) {
      const sign = piece.i % 2 === 0 ? 1 : -1
      const timer = window.setTimeout(
        () => {
          piece.angVel += sign * 1.6
        },
        piece.i * 70 + 420,
      )
      this.timers.push(timer)
    }
  }

  /* ----------------------------------------------------------- quick view */

  private setQvTab(tab: 'front' | 'back') {
    if (tab === 'back' && !this.backReady) return
    this.qv.dataset.tab = tab
    this.qvFrontTab.setAttribute('aria-selected', String(tab === 'front'))
    this.qvBackTab.setAttribute('aria-selected', String(tab === 'back'))
  }

  private syncTabs() {
    this.qvBackTab.disabled = !this.backReady
  }

  private openQv(index: number) {
    if (this.qvOpen) return
    const piece = this.pieces[index]
    if (!piece) return
    const item = this.itemAt(index)
    this.qvOpen = true
    this.qvIndex = index
    this.qvSize = 'S'
    this.adding = false

    const token = ++this.qvToken
    const source = piece.g.classList.contains('rail-hov') ? piece.front : piece.side
    const fromRect = source.getBoundingClientRect()

    this.qvCounter.textContent = `${index + 1} / ${RAIL_ORDER.length}`
    this.qvName.textContent = item.name
    this.qvPrice.textContent = `$${item.price}`
    this.qvMetaName.textContent = item.name
    this.qvLink.href = `/product/${item.slug}`
    this.qvSizes.querySelectorAll<HTMLButtonElement>('.rail-qv-size').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.textContent === 'S'))
    })
    this.setQvTab('front')
    this.syncTabs()
    this.qvAdd.classList.remove('rail-adding')
    this.qvAddSpinner.hidden = true
    this.qvAddLabel.textContent = 'Add to cart'

    this.layer.classList.add('rail-hidden')
    this.qv.classList.add('rail-qv-open')
    this.qv.setAttribute('aria-hidden', 'false')
    this.root.classList.add('rail-qv-open')

    requestAnimationFrame(() => {
      if (token !== this.qvToken || !this.qvOpen) return
      this.layoutQv()
      this.animateQvIn(token, fromRect)
    })
  }

  private layoutQv() {
    const item = this.itemAt(this.qvIndex)
    const frontH = RAIL_CROPS.front[item.k][1] + 6

    // Anchor to the band of the section that is actually on screen, below the
    // site's sticky header, so the rod and hook are never hidden by it.
    const rect = this.root.getBoundingClientRect()
    // In the overlay the site header is behind the panel, so nothing to avoid.
    const header = this.root.closest('[data-rail-overlay]') ? null : document.querySelector('header')
    const headerBottom = header ? header.getBoundingClientRect().bottom : 0
    const viewTop = clamp(headerBottom - rect.top, 0, rect.height)
    const viewBottom = Math.max(0, rect.bottom - window.innerHeight)
    this.root.style.setProperty('--rail-view-top', `${viewTop}px`)
    this.root.style.setProperty('--rail-view-bottom', `${viewBottom}px`)

    let s = 0.9 * this.u
    let hookX = 440 * this.u
    let hookY = viewTop + 62 * this.u

    if (this.isPhone) {
      const sectionTop = this.root.getBoundingClientRect().top
      const infoTop = this.qvInfo.getBoundingClientRect().top - sectionTop
      const available = Math.max(140, infoTop - (viewTop + 64) - 24)
      s = Math.min(0.46 * this.u, available / frontH, (this.W - 40) / CELL_W)
      hookX = this.W / 2
      hookY = viewTop + 64
    }

    this.qvFaceLeft = -170 * s
    this.sizeFace(this.qvFront, 'front', item.k, s)
    this.sizeFace(this.qvBack, 'back', item.k, s)
    this.qvImg.style.left = `${hookX}px`
    this.qvImg.style.top = `${hookY}px`
    this.qvRod.style.left = `${hookX}px`
    this.qvRod.style.top = `${viewTop}px`
    this.qvRod.style.height = `${hookY - viewTop}px`
  }

  private animateQvIn(token: number, fromRect: DOMRect) {
    const targetRect = this.qvFront.getBoundingClientRect()
    if (!targetRect.height) return
    const containerRect = this.qvImg.getBoundingClientRect()
    const k = fromRect.height / targetRect.height
    const dx = fromRect.left - containerRect.left - (k - 1) * this.qvFaceLeft
    const dy = fromRect.top - containerRect.top
    this.qvImg.getAnimations().forEach((animation) => animation.cancel())
    if (token !== this.qvToken) return
    this.qvImg.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${k})`, opacity: 0.6 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 700, easing: 'cubic-bezier(.22,1,.36,1)' },
    )
  }

  private closeQv() {
    if (!this.qvOpen) return
    const token = ++this.qvToken
    this.qvOpen = false
    const piece = this.pieces[this.qvIndex]
    const source = piece ? (piece.g.classList.contains('rail-hov') ? piece.front : piece.side) : null
    const toRect = source?.getBoundingClientRect()
    const targetRect = this.qvFront.getBoundingClientRect()
    const containerRect = this.qvImg.getBoundingClientRect()

    this.qvImg.getAnimations().forEach((animation) => animation.cancel())

    if (toRect && targetRect.height && containerRect.height >= 0) {
      const k = toRect.height / targetRect.height
      const dx = toRect.left - containerRect.left - (k - 1) * this.qvFaceLeft
      const dy = toRect.top - containerRect.top
      this.qvImg.animate(
        [
          { transform: 'none', opacity: 1 },
          { transform: `translate(${dx}px, ${dy}px) scale(${k})`, opacity: 0 },
        ],
        { duration: 520, easing: 'cubic-bezier(.55,0,.2,1)', fill: 'forwards' },
      )
    }

    const timer = window.setTimeout(() => {
      if (token !== this.qvToken) return
      this.qv.classList.remove('rail-qv-open')
      this.qv.setAttribute('aria-hidden', 'true')
      this.root.classList.remove('rail-qv-open')
      this.layer.classList.remove('rail-hidden')
      this.qvImg.getAnimations().forEach((animation) => animation.cancel())
    }, 520)
    this.timers.push(timer)
  }

  /* ----------------------------------------------------------------- cart */

  private addToCart() {
    if (this.adding) return
    const item = this.itemAt(this.qvIndex)
    this.adding = true
    this.qvAdd.classList.add('rail-adding')
    this.qvAddSpinner.hidden = false
    this.qvAddLabel.textContent = 'Adding…'

    const visible = this.qv.dataset.tab === 'back' ? this.qvBack : this.qvFront
    this.flyToCart(visible)

    this.addTimer = window.setTimeout(() => {
      this.adding = false
      this.qvAdd.classList.remove('rail-adding')
      this.qvAddSpinner.hidden = true
      this.qvAddLabel.textContent = 'Add to cart'
      this.opts.onAddToCart(item.slug, this.qvSize)
    }, 1000)
  }

  private flyToCart(source: HTMLElement) {
    const target = this.opts.cartTarget()
    if (!target || !source) return
    const from = source.getBoundingClientRect()
    const to = target.getBoundingClientRect()
    if (!from.width || !from.height) return
    const computed = getComputedStyle(source)
    const clone = document.createElement('div')
    clone.className = 'rail-fly'
    clone.style.left = `${from.left}px`
    clone.style.top = `${from.top}px`
    clone.style.width = `${from.width}px`
    clone.style.height = `${from.height}px`
    clone.style.backgroundImage = computed.backgroundImage
    clone.style.backgroundSize = computed.backgroundSize
    clone.style.backgroundPosition = computed.backgroundPosition
    clone.style.backgroundRepeat = 'no-repeat'
    document.body.appendChild(clone)
    this.flyClones.push(clone)

    const dx = to.left + to.width / 2 - (from.left + from.width / 2)
    const dy = to.top + to.height / 2 - (from.top + from.height / 2)
    const k = clamp(to.width / from.width, 0.1, 0.5)
    const animation = clone.animate(
      [
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) scale(${k})`, opacity: 0.2 },
      ],
      { duration: 700, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' },
    )
    animation.onfinish = () => {
      clone.remove()
      this.flyClones = this.flyClones.filter((el) => el !== clone)
    }
  }
}
