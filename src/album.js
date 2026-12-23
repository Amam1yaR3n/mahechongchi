import { awards, createProgress } from './achievements.js'
import { groups } from './destruction.js'
import { awardIcon } from './medals.js'

const lock = '<svg aria-label="未解锁" viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>'
const theme = a => 'phase-' + a.phase + (a.gold ? ' gold' : '')

export function createAlbum($, temporary = false) {
  const album = $('album'), list = $('awardList')
  let earned = 0, rendered = -1
  function draw() {
    if (rendered === earned) return
    rendered = earned
    $('score').textContent = `已解锁 ${earned} / ${awards.length}`
    $('track').style.width = (100 * earned / awards.length) + '%'
    list.innerHTML = awards.map((a, i) => {
      const open = i < earned
      return `<li class="${theme(a)} ${open ? 'won' : 'locked'}">
        ${awardIcon(i)}
        <strong>${a.title}</strong>
        <small>${a.story}</small>
        <span class="requirement">${open ? '' : lock}${a.speed}</span>
      </li>`
    }).join('')
  }
  $('collection').onclick = () => {
    draw()
    album.showModal()
    // Only scroll if the next goal falls below the fold. Start on a whole row.
    list.scrollTop = 0
    const next = list.children[earned]
    if (next && next.offsetTop + next.offsetHeight > list.clientHeight) {
      let first = earned
      while (first > 0 && next.offsetTop + next.offsetHeight - list.children[first - 1].offsetTop <= list.clientHeight)
        first--
      list.scrollTop = list.children[first].offsetTop
    }
  }
  $('closeAlbum').onclick = () => album.close()
  album.onclose = () => $('collection').focus({ preventScroll: true })

  const records = $('records'), breakdown = $('breakdown'), player = $('player')
  const format = new Intl.NumberFormat('zh-CN').format
  function drawRecords(counts) {
    const total = Object.values(counts).reduce((sum, n) => sum + n, 0)
    $('brokenTotal').textContent = format(total)
    $('brokenScore').textContent = '累计 ' + format(total)
    if (!records.open) return
    if (!total) {
      breakdown.innerHTML = '<p>还没有破坏记录</p>'
      return
    }
    breakdown.innerHTML = groups.map(([title, labels]) => {
      const keys = Object.keys(labels).filter(key => counts[key]).sort((a, b) => counts[b] - counts[a])
      if (!keys.length) return ''
      const subtotal = keys.reduce((sum, key) => sum + counts[key], 0)
      const rows = keys.map(key =>
        `<div data-model="${key}"><dt>${labels[key]}</dt><dd>${format(counts[key])}</dd></div>`).join('')
      return `<section><h3>${title}<span>${format(subtotal)}</span></h3><dl>${rows}</dl></section>`
    }).join('')
  }
  function showPlayer(players) {
    player.hidden = !players
    $('playerHint').textContent = players ? '玩家 ' + players.current : ''
    if (!players) return
    if (player.dataset.size !== String(players.size)) {
      player.dataset.size = players.size
      player.replaceChildren()
      for (let i = 1; i <= players.size; i++) player.add(new Option('本机玩家 ' + i, i))
      if (players.size < 1000) player.add(new Option('＋ 新建玩家', players.size + 1))
    }
    player.value = players.current
  }
  player.onchange = () => progress.selectPlayer(Number(player.value))
  $('destruction').onclick = () => {
    records.showModal()
    drawRecords(progress.counts())
    breakdown.scrollTop = 0
  }
  $('closeRecords').onclick = () => records.close()
  records.onclose = () => $('destruction').focus({ preventScroll: true })

  const progress = createProgress({
    ...(temporary ? { load: () => null, local: () => null, session: () => null } : {}),
    update(count, status, counts, players) {
      showPlayer(players)
      drawRecords(counts)
      $('recordsSync').textContent = status
      earned = count
      $('total').textContent = count + ' / ' + awards.length
      $('sync').textContent = status
      if (album.open) draw()
    },
  })
  window.addEventListener('pagehide', progress.pagehide)
  if (!temporary) {
    window.addEventListener('offline', progress.disconnect)
    window.addEventListener('online', progress.refresh)
    window.addEventListener('pageshow', e => { if (e.persisted) progress.refresh() })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) progress.flush()
      else if (navigator.onLine) progress.refresh()
    })
  }
  return { record: progress.record, reset: progress.restart, advance: progress.advance, flush: progress.flush }
}
