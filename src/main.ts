import { SCENE_SEC, SCENE_COUNT, DURATION_SEC } from './timeline'
import { isAddress } from '../core/address'
import { insights } from '../core/insights'
import type { Language, WalletProfile } from '../core/types'
import { CinemaAudio } from './audio'
import { dimensions, output } from './export'
import { chapters, makeFilm, short } from './film'

const TOTAL_FRAMES = DURATION_SEC * 24 // 120s * 24 slider ticks
const SPEEDS = [1, 0.75, 1.5] as const

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const btn = (id: string) => el<HTMLButtonElement>(id)
const canvas = (id: string) => el<HTMLCanvasElement>(id)

const address = el<HTMLInputElement>('address')
const seek = el<HTMLInputElement>('seek')
const hide = el<HTMLInputElement>('hide')

const lang: Language = 'en'
const say = (en: string, tr: string) => (lang === 'en' ? en : tr)

const reduced = window.matchMedia('(prefers-reduced-motion:reduce)')
const audio = new CinemaAudio(reduced.matches)

let sample: WalletProfile
let p: WalletProfile
let film: ReturnType<typeof makeFilm> | undefined
let playing = false
let opened = false
let theaterOpen = false
let playTime = 0
let speedIdx = 0
let lastTick = 0
let raf = 0
let coverRaf = 0
let hudTimer = 0
let loadId = 0
let recording = false
let exportController: AbortController | undefined
let theaterOrigin: HTMLElement | null = null
let outputURL = ''

const targetParallax = { x: 0, y: 0 }
const smoothParallax = { x: 0, y: 0 }
const dragState = {
  active: false,
  startX: 0,
  startY: 0,
  moved: false,
  targetX: 0,
  targetY: 0,
  curX: 0,
  curY: 0,
}

const coverage: Record<string, [string, string]> = {
  scope: [
    'Recent fills and transfers cover up to 30 days and 300 rows each. Balances include up to 200 tokens.',
    'Son işlemler ve transferler en çok 30 günü ve ayrı ayrı 300 satırı kapsar. En çok 200 token gösterilir.',
  ],
  capital: [
    'Complete external capital flows could not be verified. The SOL comparison is unavailable.',
    'Dış sermaye hareketleri doğrulanamadı. SOL karşılaştırması hesaplanamadı.',
  ],
  signatures: ['Finalized RPC signature history is unavailable.', 'Kesinleşmiş RPC işlem geçmişi alınamadı.'],
  activityCap: ['More activity exists beyond the returned rows.', 'Getirilen satırların ötesinde başka işlemler var.'],
  holdingsCap: ['The portfolio exceeds the fetched balance pages.', 'Cüzdandaki tüm varlıklar getirilemedi.'],
  unpriced: ['Unpriced tokens are excluded from the percentage calculation.', 'Fiyatı olmayan tokenlar yüzdelere dahil edilmedi.'],
  pnl: ['Wallet PnL is unavailable.', 'Cüzdan kâr ve zarar verisi alınamadı.'],
  trades: ['Trade history is unavailable.', 'İşlem geçmişi alınamadı.'],
  transfers: ['Transfer history is unavailable.', 'Transfer geçmişi alınamadı.'],
  ranking: ['Market-cap ranking is unavailable.', 'Piyasa değeri sıralaması alınamadı.'],
  pnlCap: ['PnL analysis covers the first 200 returned token rows.', 'Kâr ve zarar analizi getirilen ilk 200 tokenı kapsar.'],
  liquidity: ['Some liquidity quotes are missing.', 'Bazı likidite verileri eksik.'],
  candles: ['Some historical prices are missing.', 'Bazı geçmiş fiyatlar eksik.'],
  pool: ['Some pool creation times are missing.', 'Bazı havuzların kuruluş zamanı eksik.'],
}

function set(id: string, s: string) {
  el(id).textContent = s
}

function formatClock(secTotal: number) {
  const s = Math.min(DURATION_SEC, Math.max(0, Math.floor(secTotal)))
  const mm = String(Math.floor(s / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  const dmm = String(Math.floor(DURATION_SEC / 60)).padStart(2, '0')
  const dss = String(DURATION_SEC % 60).padStart(2, '0')
  return `${mm}:${ss} / ${dmm}:${dss}`
}

function updateMuteButtons() {
  const m = audio.isMuted()
  ;[btn('mute'), btn('theater-mute')].forEach(b => {
    b.textContent = m ? '🔇' : '🔊'
    b.setAttribute('aria-pressed', String(m))
    b.ariaLabel = m ? say('Unmute sound', 'Sesi aç') : say('Mute sound', 'Sesi kapat')
  })
}

function updateFullscreenButton() {
  const fs = document.fullscreenElement === el('theater')
  const b = btn('theater-fs')
  b.textContent = fs ? '🗗' : '⛶'
  b.ariaLabel = fs ? say('Exit fullscreen', 'Tam ekrandan çık') : say('Enter fullscreen', 'Tam ekran')
}

function resetHudTimer() {
  clearTimeout(hudTimer)
  const theater = el('theater')
  theater.classList.remove('hud-hidden')
  if (theaterOpen && playing && playTime < DURATION_SEC - 0.5) {
    hudTimer = window.setTimeout(() => {
      if (theaterOpen && playing && !dragState.active) {
        theater.classList.add('hud-hidden')
      }
    }, 1400)
  }
}

function text() {
  seek.max=String(TOTAL_FRAMES-1)
  document.documentElement.lang = lang
  set('eyebrow', say('Solana · Wallet cinema', 'Solana · Cüzdan sineması'))
  el('headline').innerHTML =
    lang === 'en' ? 'Your wallet, <em>in motion.</em>' : 'Cüzdanın <em>harekete geçsin.</em>'
  set(
    'lead',
    say(
      'Paste a Solana address. Turn its onchain history into a film you can keep.',
      'Bir Solana adresi gir. Cüzdanın zincir üstü geçmişini kendi filmine dönüştür.',
    ),
  )
  set('address-label', say('Solana wallet address', 'Solana cüzdan adresi'))
  address.placeholder = say('Solana wallet address', 'Solana cüzdan adresi')
  set('generate', say('Create film', 'Film oluştur'))
  set('sample', say('Play sample film', 'Örnek filmi izle'))
  set('random', say('Try an active wallet', 'Aktif bir cüzdan dene'))
  set('wallet-note', say('Public address only. No connection or signature needed.', 'Sadece herkese açık adres. Bağlantı veya imza gerekmez.'))
  set('export-description', `All ${SCENE_COUNT} chapters. ${DURATION_SEC} seconds. Your film, in the format you choose.`)
  set('cancel-export', say('Cancel export', 'Kaydı iptal et'))
  el<HTMLProgressElement>('export-progress').ariaLabel = say('Video export progress', 'Video kayıt ilerlemesi')
  const steps=[say('Activity','İşlemler'),say('Market data','Piyasa verisi'),say('Your film','Filmin')]
  el('wallet-progress').querySelectorAll('li').forEach((li,i)=>li.textContent=steps[i])
  set('monitor-title', say('Your wallet story', 'Cüzdanının hikâyesi'))
  set('poster-caption', say('Wallet archetype', 'Cüzdan arketipi'))
  set('coverage-title', say('Sources and coverage', 'Kaynaklar ve kapsam'))
  set('export-title', say('Keep your portrait.', 'Portreni kaydet.'))
  set('ratio-label', say('Aspect ratio', 'Görüntü oranı'))
  set('video', say('Export full film', 'Filmin tamamını indir'))
  set('card', say('Save PNG', 'PNG kaydet'))
  set('hide-label', say('Hide wallet address', 'Cüzdan adresini gizle'))
  set('shortcuts', say('SPACE Play · ← → Slides · O All Slides · M Sound · F Fullscreen', 'SPACE Oynat · ← → Sahne · O Tüm Sahneler · M Ses · F Tam Ekran'))
  set('theater-shortcuts', say('SPACE · ← → · O OVERVIEW · DRAG · M · F · ESC', 'SPACE · ← → · O ÖZET · SÜRÜKLE · M · F · ESC'))
  set('theater-close', say('✕ Studio', '✕ Stüdyo'))
  set('theater-export', say('Export film', 'Filmi indir'))
  set('finale-replay', say('↻ Replay film', '↻ Tekrar izle'))
  set('finale-video', say('Export full film', 'Filmin tamamını indir'))
  set('finale-card', say('Save PNG', 'PNG kaydet'))
  set('finale-studio', say('Back to studio', 'Stüdyoya dön'))
  btn('play-cover').ariaLabel = say('Play film', 'Filmi oynat')
  btn('prev').ariaLabel = say('Previous chapter', 'Önceki bölüm')
  seek.ariaLabel = say('Film position', 'Film konumu')
  btn('skip').ariaLabel = say('Next chapter', 'Sonraki bölüm')
  btn('fullscreen').ariaLabel = say('Open cinema theater', 'Sinema modunu aç')
  updateMuteButtons()
  updateFullscreenButton()
  buildTheaterChapters()
}

function buildTheaterChapters() {
  const container = el('theater-chapters')
  container.replaceChildren()
  chapters[lang].forEach((name, s) => {
    const b = document.createElement('button')
    b.className = 't-seg'
    b.title = `${String(s + 1).padStart(2, '0')} · ${name}`
    const track = document.createElement('div')
    track.className = 't-seg-track'
    const fill = document.createElement('div')
    fill.className = 't-seg-fill'
    track.append(fill)
    const label = document.createElement('span')
    label.className = 't-seg-label'
    label.textContent = `${String(s + 1).padStart(2, '0')} ${name}`
    b.append(track, label)
    b.onclick = e => {
      const rect = b.getBoundingClientRect()
      const frac = rect.width > 0 ? Math.max(0, Math.min(0.95, (e.clientX - rect.left) / rect.width)) : 0
      audio.unlock()
      audio.triggerStep()
      openTheater(s * SCENE_SEC + frac * SCENE_SEC, playing || !reduced.matches)
    }
    container.append(b)
  })
}

function drawPoster(now = performance.now()) {
  if (!film || opened || theaterOpen) return
  const c = canvas('poster')
  const cw = c.clientWidth || 640
  const ch = c.clientHeight || 372
  const w = Math.max(380, Math.min(1200, Math.round(cw * 1.35)))
  const h = Math.max(220, Math.round(w / (cw / ch || 1.72)))
  if (c.width !== w || c.height !== h) {
    c.width = w
    c.height = h
  }
  const idleT = reduced.matches ? 0.30 : 0.28 + 0.14 * Math.sin(now * 0.00055)
  smoothParallax.x += (targetParallax.x - smoothParallax.x) * 0.08
  smoothParallax.y += (targetParallax.y - smoothParallax.y) * 0.08
  film.draw(c.getContext('2d')!, w, h, SCENE_COUNT - 2, idleT, false, smoothParallax)
}

function startCoverLoop() {
  cancelAnimationFrame(coverRaf)
  if (opened || theaterOpen || reduced.matches || document.hidden) return
  const loop = (now: number) => {
    if (!film || opened || theaterOpen || reduced.matches || document.hidden) return
    drawPoster(now)
    coverRaf = requestAnimationFrame(loop)
  }
  coverRaf = requestAnimationFrame(loop)
}

function stopCoverLoop() {
  cancelAnimationFrame(coverRaf)
}

function resetDownload() {
  if (outputURL) URL.revokeObjectURL(outputURL)
  outputURL = ''
  el('share-links').replaceChildren()
  set('export-status', '')
}

function refresh() {
  text()
  film?.dispose()
  const i = insights(p)
  const currentFilm = makeFilm(p, lang, hide.checked)
  film = currentFilm

  void currentFilm.ready
    .then(() => {
      if (film !== currentFilm) return
      if (theaterOpen || opened) paint()
      else drawPoster()
    })
    .catch(() => {})

  set('poster-name', lang === 'en' ? i.type : i.nameTR)
  set('poster-address', hide.checked ? '' : short(p.address))
  set('mode', p.sample ? say('Sample film', 'Örnek film') : say('Wallet film', 'Cüzdan filmi'))
  el('theater').dataset.sample=String(!!p.sample)
  set(
    'theater-badge',
    p.sample ? say('SAMPLE FILM', 'ÖRNEK FİLM') : hide.checked ? 'SOLANA' : short(p.address),
  )

  const ul = document.createElement('ul')
  const notes = p.sample
    ? [
        say(
          'Illustrative sample. Holdings, trades and capital flows are fictional.',
          'Temsili örnek. Varlıklar, işlemler ve sermaye hareketleri kurgusaldır.',
        ),
      ]
    : [
        say('Snapshot', 'Veri zamanı') + ' · ' + new Date(p.asOf * 1000).toISOString(),
        say('Priced positions', 'Fiyatlanan varlıklar') + ' · ' + i.priced + '/' + p.holdings.length,
        say('RPC signatures observed', 'Gözlenen RPC işlem imzaları') + ' · ' + (p.txCount ?? '—') + (p.txCapped ? '+' : ''),
        say('Retrieved fills / matched exits', 'Getirilen takaslar / eşleşen çıkışlar') +
          ' · ' +
          (p.tradeCount ?? '—') +
          ' / ' +
          p.trades.length,
        ...p.coverage.map(k => coverage[k]?.[lang === 'en' ? 0 : 1] ?? k),
      ]
  for (const note of notes) {
    const li = document.createElement('li')
    li.textContent = note
    ul.append(li)
  }
  el('coverage').replaceChildren(ul)
  drawPoster()
  paint()
  startCoverLoop()
}

function getCombinedParallax() {
  smoothParallax.x += (targetParallax.x - smoothParallax.x) * 0.1
  smoothParallax.y += (targetParallax.y - smoothParallax.y) * 0.1
  if (!dragState.active) {
    dragState.targetX *= 0.88
    dragState.targetY *= 0.88
  }
  dragState.curX += (dragState.targetX - dragState.curX) * 0.16
  dragState.curY += (dragState.targetY - dragState.curY) * 0.16
  return {
    x: smoothParallax.x + dragState.curX,
    y: smoothParallax.y + dragState.curY,
  }
}

function paint() {
  if (!film) return
  const clampedTime = Math.max(0, Math.min(DURATION_SEC, playTime))
  const globalProg = clampedTime / DURATION_SEC
  const sceneFloat = Math.min(SCENE_COUNT - 0.0001, globalProg * SCENE_COUNT)
  const s = Math.floor(sceneFloat)
  const t = clampedTime >= DURATION_SEC ? 1 : sceneFloat - s

  const px = getCombinedParallax()
  if (theaterOpen) {
    const tc = canvas('theater-screen')
    film.draw(tc.getContext('2d')!, tc.width, tc.height, s, t, reduced.matches, px)
  } else if (opened) {
    const c = canvas('screen')
    film.draw(c.getContext('2d')!, c.width, c.height, s, t, reduced.matches, px)
  }

  const timeStr = formatClock(clampedTime)
  set('time', timeStr)
  set('theater-time', timeStr)

  const sliderPos = Math.min(TOTAL_FRAMES - 1, Math.round(globalProg * (TOTAL_FRAMES - 1)))
  seek.value = String(sliderPos)

  const glyph = playing ? 'Ⅱ' : clampedTime >= DURATION_SEC - 0.05 ? '↻' : '▶'
  set('play', glyph)
  set('theater-play', glyph)
  const playLabel = playing ? say('Pause', 'Duraklat') : say('Play', 'Oynat')
  btn('play').ariaLabel = playLabel
  btn('theater-play').ariaLabel = playLabel

  Array.from(el('theater-chapters').children).forEach((seg, idx) => {
    seg.setAttribute('aria-current', String(idx === s))
    const fill = seg.querySelector<HTMLElement>('.t-seg-fill')
    if (fill) {
      const pct = idx < s ? 100 : idx > s ? 0 : clampedTime >= DURATION_SEC ? 100 : t * 100
      fill.style.width = `${pct.toFixed(1)}%`
    }
  })

  el('finale-bar').hidden = !(theaterOpen && clampedTime >= DURATION_SEC - 0.5)
}

function pause() {
  playing = false
  cancelAnimationFrame(raf)
  audio.pause()
  if (theaterOpen) resetHudTimer()
  if (film) paint()
}

function animate(now: number) {
  if (!playing) return
  const dt = Math.min(0.1, Math.max(0, (now - lastTick) / 1000)) * SPEEDS[speedIdx]
  lastTick = now
  playTime = Math.min(DURATION_SEC, playTime + dt)
  audio.update(playTime / DURATION_SEC, true)
  paint()
  if (playTime >= DURATION_SEC) {
    pause()
    return
  }
  raf = requestAnimationFrame(animate)
}

function resizeCanvases() {
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  if (theaterOpen) {
    const tc = canvas('theater-screen')
    tc.width = Math.max(640, Math.round(window.innerWidth * dpr))
    tc.height = Math.max(360, Math.round(window.innerHeight * dpr))
  }
  const c = canvas('screen')
  const cw = c.clientWidth || 960
  c.width = Math.min(2560, Math.max(960, Math.round(cw * dpr)))
  c.height = Math.round((c.width * 9) / 16)
}

function openAt(timeSeconds: number, autoplay: boolean) {
  pause()
  stopCoverLoop()
  opened = true
  playTime = Math.max(0, Math.min(DURATION_SEC, timeSeconds))
  audio.resetTriggers(playTime / DURATION_SEC)
  el('cover').hidden = true
  el('player').hidden = false
  resizeCanvases()
  paint()
  if (autoplay) {
    audio.unlock()
    playing = true
    lastTick = performance.now()
    audio.update(playTime / DURATION_SEC, true)
    raf = requestAnimationFrame(animate)
    paint()
  }
}

function openTheater(timeSeconds: number, autoplay: boolean) {
  if (!theaterOpen) theaterOrigin = document.activeElement as HTMLElement | null
  el('result').hidden = false
  theaterOpen = true
  const theater = el('theater')
  theater.hidden = false
  document.body.style.overflow = 'hidden'
  for (const node of document.querySelectorAll<HTMLElement>('body > header,body > main,body > footer')) node.inert = true
  openAt(timeSeconds, autoplay)
  btn('theater-close').focus({preventScroll:true})
  resetHudTimer()
}

function toggleOverview(force?: boolean) {
  const ov = el('theater-overview')
  const show = force !== undefined ? force : ov.hidden
  if (!show) {
    ov.hidden = true
    return
  }
  if (!theaterOpen) openTheater(playTime, false)
  pause()
  ov.replaceChildren()
  const curScene = Math.min(SCENE_COUNT - 1, Math.floor((playTime / DURATION_SEC) * SCENE_COUNT))
  chapters[lang].forEach((name, idx) => {
    const card = document.createElement('button')
    card.className = 'ov-card'
    card.setAttribute('aria-current', String(idx === curScene))
    const th = document.createElement('canvas')
    th.width = 320
    th.height = 180
    film?.renderThumb(th.getContext('2d')!, 320, 180, idx)
    const cap = document.createElement('span')
    cap.textContent = `${String(idx + 1).padStart(2, '0')} · ${name}`
    card.append(th, cap)
    card.onclick = () => {
      ov.hidden = true
      audio.unlock()
      audio.triggerStep()
      openTheater(idx * SCENE_SEC, !reduced.matches)
    }
    ov.append(card)
  })
  ov.hidden = false
}

function closeTheater() {
  if (!theaterOpen) return
  el('theater-overview').hidden = true
  pause()
  theaterOpen = false
  clearTimeout(hudTimer)
  el('theater').hidden = true
  el('finale-bar').hidden = true
  document.body.style.overflow = ''
  for (const node of document.querySelectorAll<HTMLElement>('body > header,body > main,body > footer')) node.inert = false
  theaterOrigin?.focus({preventScroll:true})
  if (document.fullscreenElement === el('theater')) {
    void document.exitFullscreen().catch(() => {})
  }
  resizeCanvases()
  paint()
}

function toggle() {
  audio.unlock()
  if (!theaterOpen && !opened) {
    openTheater(0, true)
    return
  }
  if (playing) pause()
  else {
    const startAt = playTime >= DURATION_SEC - 0.05 ? 0 : playTime
    if (theaterOpen) openTheater(startAt, true)
    else openAt(startAt, true)
  }
}

function jumpChapter(delta: number) {
  audio.unlock()
  audio.triggerStep()
  const curScene = Math.min(SCENE_COUNT - 1, Math.floor((playTime / DURATION_SEC) * SCENE_COUNT))
  const nextScene = Math.max(0, Math.min(SCENE_COUNT - 1, curScene + delta))
  if (theaterOpen) openTheater(nextScene * SCENE_SEC, playing || !reduced.matches)
  else openAt(nextScene * SCENE_SEC, playing || !opened)
}

function toggleOSFullscreen() {
  const t = el('theater')
  if (!theaterOpen) {
    openTheater(playTime, playing || !reduced.matches)
  }
  if (document.fullscreenElement === t) {
    void document.exitFullscreen().catch(() => {})
  } else {
    void t.requestFullscreen?.().catch(() => {})
  }
}

function errors(code: string) {
  const messages: Record<string, [string, string]> = {
    address: ['Enter a valid Solana address.', 'Geçerli bir Solana adresi gir.'],
    empty: ['No holdings or recent activity were found.', 'Varlık veya yakın tarihli işlem bulunamadı.'],
    rate: ['Too many requests. Try again in a minute.', 'Çok fazla istek var. Bir dakika sonra tekrar dene.'],
    key: ['Live data requires a working server API key.', 'Canlı veri için geçerli bir sunucu API anahtarı gerekiyor.'],
  }
  return (
    (messages[code]?.[lang === 'en' ? 0 : 1] ??
      say('The data provider is unavailable.', 'Veri sağlayıcıya ulaşılamıyor.')) +
    ' ' +
    say('You can play the sample film.', 'Örnek filmi izleyebilirsin.')
  )
}

function phase(s: string) {
  const current = ['reading','pricing','building'].indexOf(s)
  el('wallet-progress').querySelectorAll('li').forEach((li,i)=>{
    li.classList.toggle('active',i===current)
    li.classList.toggle('done',i<current)
  })
  return (
    ({
      reading: say('Reading wallet activity…', 'Cüzdan işlemleri okunuyor…'),
      pricing: say('Checking prices and liquidity…', 'Fiyatlar ve likidite kontrol ediliyor…'),
      building: say('Building your 3D film…', '3D filmin hazırlanıyor…'),
    } as Record<string, string>)[s] ?? ''
  )
}

function busy(on: boolean) {
  btn('generate').disabled = on
  btn('random').disabled = on
  address.readOnly = on
  el('wallet-form').setAttribute('aria-busy',String(on))
  el('wallet-progress').hidden = !on
  set('generate',on?say('Creating…','Hazırlanıyor…'):say('Create film','Film oluştur'))
}

async function loadWallet(random = false) {
  audio.unlock()
  const id = ++loadId
  let a = address.value.trim()
  if (!random && !isAddress(a)) {
    address.setAttribute('aria-invalid','true')
    set('status', errors('address'))
    address.focus()
    return
  }
  address.removeAttribute('aria-invalid')
  pause()
  busy(true)
  set('status', phase('reading'))
  try {
    if (random) {
      const r = await fetch('/api/active',{signal:AbortSignal.timeout(30000)})
      const data = await r.json()
      if (!r.ok) throw Error(data.error)
      a = data.address
      if (id !== loadId) return
      address.value = a
    }
    const r = await fetch('/api/wallet?address=' + encodeURIComponent(a), {
      headers: { Accept: 'application/x-ndjson' },
      signal: AbortSignal.timeout(60000),
    })
    if (!r.ok) throw Error((await r.json()).error)
    const reader = r.body!.getReader()
    const decoder = new TextDecoder()
    let buf = ''
    let result: WalletProfile | undefined
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (id !== loadId) {
        await reader.cancel()
        return
      }
      buf += decoder.decode(value, { stream: true })
      let end: number
      while ((end = buf.indexOf('\n')) >= 0) {
        const msg = JSON.parse(buf.slice(0, end))
        buf = buf.slice(end + 1)
        if (msg.error) throw Error(msg.error)
        if (msg.phase) set('status', phase(msg.phase))
        if (msg.profile) result = msg.profile
      }
    }
    if (id !== loadId) return
    if (!result || result.sample || result.address !== a) throw Error('upstream')
    p = result
    resetDownload()
    refresh()
    await film?.ready
    set('status', '')
    openTheater(0, !reduced.matches)
  } catch (e) {
    if (id === loadId) set('status', errors((e as Error).message))
  } finally {
    if (id === loadId) busy(false)
  }
}

function saveLink(file: File) {
  if (outputURL) URL.revokeObjectURL(outputURL)
  outputURL = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = outputURL
  a.download = file.name
  a.textContent = say('Download again', 'Tekrar indir')
  const x = document.createElement('a')
  x.href =
    'https://twitter.com/intent/tweet?text=' +
    encodeURIComponent(
      (p.sample ? 'Sample · ' : '') +
        'Wallet Portrait · ' +
        (hide.checked ? 'Solana' : short(p.address)) +
        ' · @coingecko_api',
    )
  x.target = '_blank'
  x.rel = 'noreferrer'
  x.textContent = say('Share on X', 'X’te paylaş')
  el('share-links').replaceChildren(a, x)
  a.click()
  if (navigator.canShare?.({ files: [file] })) {
    const b = document.createElement('button')
    b.textContent = say('Share file', 'Dosyayı paylaş')
    b.onclick = () => {
      void navigator.share({ files: [file], title: 'Wallet Portrait' }).catch(() => {})
    }
    el('share-links').append(b)
  }
}

async function save(video: boolean) {
  if (recording || !film) return
  pause()
  film.setSplitOverride(null)
  resetDownload()
  recording = true
  exportController = new AbortController()
  document.body.classList.add('exporting')
  const progress = el<HTMLProgressElement>('export-progress')
  progress.value = 0
  progress.hidden = !video
  btn('cancel-export').hidden = !video
  const controls = Array.from(
    document.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>('button,select,input'),
  )
  const enabled = controls.filter(c => !c.disabled && c.id !== 'cancel-export')
  enabled.forEach(c => (c.disabled = true))
  try {
    set('export-status', say('Preparing export…', 'Dosya hazırlanıyor…'))
    const ratio = el<HTMLSelectElement>('ratio').value as keyof typeof dimensions
    const b = await output(film, ratio, video, n => {
      progress.value = n
      set('export-status', say('Recording', 'Kaydediliyor') + ' · ' + n + '% · ' + say('Keep this tab open.','Bu sekmeyi açık tut.'))
    }, !audio.isMuted(), exportController.signal, p.sample?say('Sample · illustrative wallet','Örnek · temsili cüzdan'):'',
    )
    const ext = b.type.includes('png') ? 'png' : b.type.includes('mp4') ? 'mp4' : 'webm'
    saveLink(new File([b], (p.sample ? 'sample-' : '') + 'wallet-portrait.' + ext, { type: b.type }))
    set(
      'export-status',
      video && ext === 'png'
        ? say('Video capture unavailable. Your PNG card is ready.', 'Video kaydı kullanılamıyor. PNG kartın hazır.')
        : say('Your file is ready.', 'Dosyan hazır.'),
    )
  } catch (e) {
    set('export-status', (e as Error).name === 'AbortError'
      ? say('Export stopped. Keep this tab visible when you try again.', 'Kayıt durduruldu. Yeniden denerken bu sekmeyi görünür tut.')
      : say('Export failed. Try the PNG card.', 'Kayıt başarısız. PNG kartını dene.'))
  } finally {
    recording = false
    exportController = undefined
    document.body.classList.remove('exporting')
    progress.hidden = true
    btn('cancel-export').hidden = true
    enabled.forEach(c => (c.disabled = false))
  }
}

function wireDragOrbit(targetCanvas: HTMLCanvasElement, clickToToggle: boolean) {
  targetCanvas.addEventListener('pointerdown', e => {
    dragState.active = true
    dragState.startX = e.clientX
    dragState.startY = e.clientY
    dragState.moved = false
    targetCanvas.setPointerCapture(e.pointerId)
    if (theaterOpen) el('theater').classList.add('dragging')
    else targetCanvas.classList.add('dragging')
    resetHudTimer()
  })

  targetCanvas.addEventListener('pointermove', e => {
    const rect = targetCanvas.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) {
      targetParallax.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2
      targetParallax.y = -((e.clientY - rect.top) / rect.height - 0.5) * 2
    }
    if (dragState.active) {
      const dx = e.clientX - dragState.startX
      const dy = e.clientY - dragState.startY
      if (Math.hypot(dx, dy) > 5) dragState.moved = true
      const curScene = Math.min(SCENE_COUNT - 1, Math.floor((playTime / DURATION_SEC) * SCENE_COUNT))
      if (curScene === 10 && rect.width > 0) {
        // Scene 10 ('Two Futures'): live interactive draggable split line just like the reference!
        const splitFrac = Math.max(0.02, Math.min(0.98, (e.clientX - rect.left) / rect.width))
        film?.setSplitOverride(splitFrac)
      } else {
        dragState.targetX = Math.max(-1.6, Math.min(1.6, (-dx / Math.max(200, rect.width)) * 4.2))
        dragState.targetY = Math.max(-1.2, Math.min(1.2, (dy / Math.max(200, rect.height)) * 3.4))
      }
    }
    if (theaterOpen) resetHudTimer()
    if ((opened || theaterOpen) && !playing) paint()
  })

  const endDrag = (e: PointerEvent) => {
    if (!dragState.active) return
    dragState.active = false
    if (targetCanvas.hasPointerCapture(e.pointerId)) {
      targetCanvas.releasePointerCapture(e.pointerId)
    }
    el('theater').classList.remove('dragging')
    targetCanvas.classList.remove('dragging')
    if (clickToToggle && !dragState.moved) {
      toggle()
    }
    resetHudTimer()
  }
  targetCanvas.addEventListener('pointerup', endDrag)
  targetCanvas.addEventListener('pointercancel', endDrag)
  targetCanvas.addEventListener('pointerleave', () => {
    targetParallax.x = 0
    targetParallax.y = 0
    if ((opened || theaterOpen) && !playing) paint()
  })
}

async function init() {
  text()
  const r = await fetch('/sample.json')
  if (!r.ok) throw Error('sample')
  sample = await r.json()
  p = sample

  el('wallet-form').onsubmit = e => {
    e.preventDefault()
    void loadWallet()
  }
  address.oninput = () => {
    address.removeAttribute('aria-invalid')
    if (!address.readOnly) set('status','')
  }
  btn('cancel-export').onclick = () => exportController?.abort()
  window.addEventListener('beforeunload',e=>{
    if(recording){e.preventDefault();e.returnValue=''}
  })
  btn('random').onclick = () => void loadWallet(true)
  btn('sample').onclick = async () => {
    ++loadId
    busy(false)
    pause()
    p = sample
    address.removeAttribute('aria-invalid')
    if(!isAddress(address.value.trim()))address.value=''
    set('status', '')
    resetDownload()
    refresh()
    await film?.ready
    openTheater(0, !reduced.matches)
  }

  hide.onchange = () => {
    resetDownload()
    refresh()
  }
  btn('video').onclick = () => void save(true)
  btn('theater-export').onclick = () => {closeTheater();el('share').scrollIntoView({block:'center'});btn('video').focus()}
  btn('card').onclick = () => void save(false)

  btn('play').onclick = toggle
  btn('play-cover').onclick = async () => {audio.unlock();await film?.ready;openTheater(0, !reduced.matches)}
  btn('prev').onclick = () => jumpChapter(-1)
  btn('skip').onclick = () => jumpChapter(1)
  btn('fullscreen').onclick = () => openTheater(playTime, playing || !reduced.matches)

  const toggleMute = () => {
    audio.setMuted(!audio.isMuted())
    updateMuteButtons()
    if (playing) audio.update(playTime / DURATION_SEC, true)
    resetHudTimer()
  }
  btn('mute').onclick = toggleMute
  btn('theater-mute').onclick = toggleMute
  btn('theater-fs').onclick = toggleOSFullscreen
  btn('theater-close').onclick = closeTheater
  btn('theater-play').onclick = toggle
  btn('theater-prev').onclick = () => jumpChapter(-1)
  btn('theater-skip').onclick = () => jumpChapter(1)
  btn('theater-speed').onclick = () => {
    speedIdx = (speedIdx + 1) % SPEEDS.length
    set('theater-speed', `${SPEEDS[speedIdx]}×`)
    resetHudTimer()
  }

  btn('finale-replay').onclick = () => openTheater(0, true)
  btn('finale-video').onclick = () => {
    closeTheater()
    el('share').scrollIntoView({ behavior: 'smooth' })
    void save(true)
  }
  btn('finale-card').onclick = () => {
    closeTheater()
    el('share').scrollIntoView({ behavior: 'smooth' })
    void save(false)
  }
  btn('finale-studio').onclick = () => {
    closeTheater()
    el('studio').scrollIntoView({ behavior: 'smooth' })
  }

  seek.oninput = () => {
    const t = (Number(seek.value) / (TOTAL_FRAMES - 1)) * DURATION_SEC
    openAt(t, false)
  }

  wireDragOrbit(canvas('theater-screen'), true)
  wireDragOrbit(canvas('screen'), false)

  el('cover').addEventListener('pointermove', e => {
    const rect = el('cover').getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    targetParallax.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2
    targetParallax.y = -((e.clientY - rect.top) / rect.height - 0.5) * 2
  })
  el('cover').addEventListener('pointerleave', () => {
    targetParallax.x = 0
    targetParallax.y = 0
  })

  window.addEventListener('keydown', e => {
    if(theaterOpen) resetHudTimer()
    if(theaterOpen && e.code === 'Tab'){
      const targets=Array.from(el('theater').querySelectorAll<HTMLButtonElement>('button:not(:disabled)')).filter(b=>b.getClientRects().length)
      const first=targets[0],last=targets.at(-1)
      if(e.shiftKey && document.activeElement===first){e.preventDefault();last?.focus()}
      else if(!e.shiftKey && document.activeElement===last){e.preventDefault();first?.focus()}
    }
    if (!opened || recording) return
    const target = e.target as HTMLElement | null
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return
    }
    if (e.code === 'Escape' && !el('theater-overview').hidden) {
      e.preventDefault()
      toggleOverview(false)
    } else if (e.code === 'Escape' && theaterOpen) {
      e.preventDefault()
      closeTheater()
    } else if (e.code === 'KeyO') {
      e.preventDefault()
      toggleOverview()
    } else if (e.code === 'Space' || e.code === 'KeyA') {
      e.preventDefault()
      toggle()
    } else if (e.code === 'ArrowRight') {
      e.preventDefault()
      jumpChapter(1)
    } else if (e.code === 'ArrowLeft') {
      e.preventDefault()
      jumpChapter(-1)
    } else if (e.code === 'KeyM') {
      e.preventDefault()
      toggleMute()
    } else if (e.code === 'KeyF') {
      e.preventDefault()
      toggleOSFullscreen()
    } else if ((e.code >= 'Digit1' && e.code <= 'Digit9') || e.code === 'Digit0') {
      e.preventDefault()
      const idx = e.code === 'Digit0' ? 9 : Number(e.code.slice(5)) - 1
      audio.unlock()
      audio.triggerStep()
      openTheater(idx * SCENE_SEC, !reduced.matches)
    }
  })

  document.addEventListener('fullscreenchange', () => {
    updateFullscreenButton()
    resizeCanvases()
    if (theaterOpen || opened) paint()
    else drawPoster()
  })

  window.addEventListener('resize', () => {
    resizeCanvases()
    if (theaterOpen || opened) paint()
    else drawPoster()
  })

  new ResizeObserver(() => {
    if (theaterOpen || opened) {
      resizeCanvases()
      paint()
    } else {
      drawPoster()
    }
  }).observe(el('monitor'))

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      exportController?.abort()
      if (playing) pause()
      stopCoverLoop()
    } else if (!opened && !theaterOpen) {
      startCoverLoop()
    }
  })
}

// Dev-only capture hook: deterministic frame seeking for screenshot tests (absent from production builds)
if (import.meta.env.DEV) {
  ;(window as unknown as { __portrait: object }).__portrait = {
    seek: (sec: number) => openTheater(sec, false),
    ready: () => film?.ready,
  }
}

export const startStudio = () => init().catch(() =>
  set('status', say('The studio could not load. Reload this page.', 'Stüdyo yüklenemedi. Sayfayı yenile.')),
)
