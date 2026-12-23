// Storage and the viewport can start concurrently, including on a slow connection.
let loading
export async function loadToy() {
  if (window.toy) return window.toy
  if (!/(^|\.)bilibili(?:toy)?\.com$/i.test(location.hostname)) return
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.onload = resolve
    script.onerror = reject
    script.src = 'https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js'
    document.head.append(script)
  }).finally(() => { loading = undefined })
  await loading
  return window.toy
}

export async function bounded(request) {
  let timer
  try {
    return await Promise.race([request, new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('Toy timeout')), 4000)
    })])
  } finally {
    clearTimeout(timer)
  }
}
