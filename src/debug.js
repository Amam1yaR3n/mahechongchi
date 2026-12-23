// Only included by the debug build. No URL or saved setting enables this module.
import { epochs, journeyAtSpeed, journeySeconds, pace, progressAt } from './rules.js'

// Existing terrain coordinates, no debug-only spawns or artificial hits.
// Each route starts on the approach, facing the actual encounter.
export const encounters=[
  ['蓝鲸','whale',0,-960], ['巨型章鱼','octopus',0,-1056],
  ['非洲象群','elephant',0,-384], ['千年巨榕','banyan',0,-480],
  ['双发喷气客机','airliner',0,-768,0,Math.PI], ['摩天轮','wheel',0,-768,96,Math.PI],
  ['集装箱货轮','freighter',0,-1152], ['蒸汽火车','train',1,-192],
  ['齐柏林飞艇','airship',1,-768,0,Math.PI], ['巨型铜钟','bell',2,-192],
  ['文官石像','statue',2,-768,0,Math.PI], ['巨型龙舟','dragonboat',2,-1152],
  ['巨型甲龙','ankylosaur',4,-768,-96,Math.PI], ['巨型沧龙','mosasaur',4,-977],
  ['巨型三角龙','triceratops',4,-768,96,Math.PI], ['坠落中的陨石','meteor',5,-192],
  ['霸王龙','rex',4,-768,0,Math.PI],
]

export function approach([name,type,age,z,x=0,yaw=0]) {
  const epoch=epochs[age]
  const journey=journeyAtSpeed(epoch,294)
  const progress=progressAt(journey)
  const distance=type==='meteor'?126:79
  return {x:x-Math.sin(yaw)*distance,z:z+Math.cos(yaw)*distance,yaw,
    ...progress,journey,v:pace(progress.game,age).v}
}

function setupSafeAreaGuide($) {
  $('menu').querySelector('.setting').insertAdjacentHTML('beforebegin', `
    <label class="setting">显示安全区
      <input type="checkbox" id="debugSafeArea" autocomplete="off"
        style="width:22px;height:22px;accent-color:#57f3ff">
    </label>`)
  const toggle = $('debugSafeArea')
  const guide = document.createElement('div')
  guide.hidden = true
  guide.style.cssText = `
    position:fixed;pointer-events:none;top:var(--safe-top);left:var(--safe-left);
    width:var(--usable-w);height:calc(var(--view-h) - var(--safe-top) - var(--safe-bottom));display:grid;place-items:center;
    box-shadow:inset 0 0 0 2px #57f3ff,0 0 0 100vmax #06233055`
  const label = document.createElement('div')
  label.style.cssText = `
    background:#061d2cee;color:#bafaff;padding:6px 10px;border-radius:6px;
    text-align:center;white-space:pre-line;font:600 12px/1.55 system-ui`
  guide.append(label)
  document.body.append(guide)
  const root = document.documentElement
  function updateGuide() {
    const px = name => parseFloat(root.style.getPropertyValue('--' + name))
    if (!px('view-w')) {
      label.textContent = '浏览器安全区 · 未收到 Toy 容器数据'
      return
    }
    label.textContent = `Toy   ${px('view-w')} × ${px('view-h')} CSS px\n` +
      `上 ${px('safe-top')}　右 ${px('safe-right')}　下 ${px('safe-bottom')}　左 ${px('safe-left')}`
  }
  const observer = new MutationObserver(updateGuide)
  toggle.onchange = () => {
    guide.hidden = !toggle.checked
    if (guide.hidden) return observer.disconnect()
    observer.observe(root, { attributeFilter: ['style'] })
    updateGuide()
  }
}

export function setupDebug($, config, switchAge) {
  setupSafeAreaGuide($)
  $('menu').querySelector('.setting').insertAdjacentHTML('beforebegin', `
    <div class="setting">
      <span><label for="mode">体验模式</label><small id="modeTime"></small></span>
      <select id="mode" autocomplete="off" aria-describedby="modeTime">
        <option value="1">普通模式 · 1×</option>
        <option value="12">快速体验 · 12×</option>
        <option value="24">极速体验 · 24×</option>
      </select>
    </div>
    <div class="setting">
      <label for="debugAge">切换时代</label>
      <select id="debugAge" autocomplete="off">
        ${epochs.map(({ name }, age) => `<option value="${age}">${name}</option>`).join('')}
      </select>
    </div>`)
  $('debugAge').closest('.setting').insertAdjacentHTML('afterend', `
    <div class="setting">
      <label for="debugGiant">巨物试玩</label>
      <select id="debugGiant" autocomplete="off">
        <option value="">选择对象</option>
        ${encounters.map(([name,type])=>`<option value="${type}">${name}</option>`).join('')}
      </select>
    </div>`)
  const giant=$('debugGiant')
  giant.onchange=()=>{
    const entry=encounters.find(e=>e[1]===giant.value)
    if(!entry) return
    giant.value=''
    switchAge(entry[2],approach(entry))
  }
  const ageSelect = $('debugAge')
  ageSelect.onchange = () => switchAge(+ageSelect.value)
  const select = $('mode')
  select.value = String(config.rate)
  const badge = document.createElement('span')
  badge.id = 'debugInfo'
  badge.style.cssText = 'background:#131b32c9;color:#ffdb7a;padding:2px 6px;border-radius:5px;font:600 11px/1.4 system-ui'
  $('eraHeading').append(badge)
  let stats
  if (config.stats) {
    stats = document.createElement('div')
    stats.hidden = true
    stats.style.cssText = 'width:fit-content;max-width:100%;margin-top:7px;padding:4px 6px;background:#131b32c9;color:#ffdb7a;border-radius:5px;font:600 11px/1.45 monospace;white-space:pre-wrap;overflow-wrap:anywhere'
    $('eraPanel').append(stats)
  }
  function update() {
    const seconds = journeySeconds(+select.value)
    $('modeTime').textContent = `全程 ${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`
    badge.textContent = '调试版 ' + select.value + '×'
  }
  select.onchange = update
  update()

  let frames = 0, since = 0
  return {
    get rate() { return +select.value },
    showAge(age) { ageSelect.value = String(age) },
    frame(now, state, canvas) {
      if (!config.stats) return
      if (!since || now - since > 2000) {
        since = now
        frames = 0
        return
      }
      frames++
      if (now - since < 500) return
      const fps = Math.round(frames * 1000 / (now - since))
      stats.hidden = false
      stats.textContent = `${fps} FPS  ${canvas.width}×${canvas.height}\nX${state.x.toFixed(1)} Y${state.y.toFixed(1)} Z${state.z.toFixed(1)}`
      since = now
      frames = 0
    },
  }
}
