export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/api/')) return proxy(request, env)

    const shareMatch = /^\/s\/([^/]+)(?:\/page)?\/?$/.exec(url.pathname)
    if (shareMatch && (request.method === 'GET' || request.method === 'HEAD')) {
      return serveSharedPage(request, env, url, shareMatch[1])
    }

    return env.ASSETS.fetch(request)
  },
}

async function proxy(request, env) {
  const incoming = new URL(request.url)
  const target = new URL(incoming.pathname + incoming.search, env.API_ORIGIN)
  const res = await fetch(target, {
    method: request.method,
    headers: request.headers,
    body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body,
    redirect: 'manual',
  })
  return new Response(res.body, res)
}

async function serveSharedPage(request, env, url, rawShareId) {
  const assetRes = await env.ASSETS.fetch(request)
  const contentType = assetRes.headers.get('content-type') || ''
  if (!contentType.includes('text/html')) return assetRes

  let meta = null
  if (env.API_ORIGIN) {
    try {
      const metaUrl = new URL(`/api/v1/shares/${encodeURIComponent(rawShareId)}/meta`, env.API_ORIGIN)
      const metaRes = await fetch(metaUrl, { headers: { accept: 'application/json' } })
      if (metaRes.ok) meta = await metaRes.json()
    } catch {
      // Fall back to generic metadata if the backend is briefly unreachable.
    }
  }

  const isAdult = Boolean(meta?.isAdult)
  const pageTitle = !meta
    ? 'Shared chat — Ballerina Cappuccina'
    : isAdult
      ? 'Shared chat (18+) — Ballerina Cappuccina'
      : `${meta.title} — Ballerina Cappuccina`
  const description = !meta
    ? 'View a shared conversation on Ballerina Cappuccina.'
    : isAdult
      ? 'An 18+ shared conversation on Ballerina Cappuccina. Open to verify age and view.'
      : 'Read this shared conversation and continue it with Ballerina Cappuccina.'

  const headers = new Headers(assetRes.headers)
  headers.set('X-Robots-Tag', 'noindex, nofollow')

  const baseRes = new Response(assetRes.body, {
    status: assetRes.status,
    statusText: assetRes.statusText,
    headers,
  })

  if (typeof HTMLRewriter === 'undefined') return baseRes

  return new HTMLRewriter()
    .on('head', {
      element(el) {
        el.append('<meta name="robots" content="noindex, nofollow" />', { html: true })
      },
    })
    .on('title', {
      element(el) {
        el.setInnerContent(pageTitle)
      },
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute('content', description)
      },
    })
    .on('meta[property="og:title"]', {
      element(el) {
        el.setAttribute('content', pageTitle)
      },
    })
    .on('meta[property="og:description"]', {
      element(el) {
        el.setAttribute('content', description)
      },
    })
    .on('meta[property="og:url"]', {
      element(el) {
        el.setAttribute('content', url.href)
      },
    })
    .transform(baseRes)
}
