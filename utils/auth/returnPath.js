export const DEFAULT_RETURN_PATH = '/account'

// Destinations that exist behind the training login boundary.
const trainingReturnPattern = /^\/training(\/(?:0[0-7]|setup|roster|access))?$/

function parseConfiguredUrl(value, fallbackProtocol = 'https:') {
  if (typeof value !== 'string' || !value.trim()) return null
  const raw = value.trim()
  try {
    return new URL(raw.includes('://') ? raw : `${fallbackProtocol}//${raw}`)
  } catch {
    return null
  }
}

function configuredUrls() {
  const site = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_SITE_URL : ''
  const vercel = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_VERCEL_URL : ''
  return [parseConfiguredUrl(site), parseConfiguredUrl(vercel)].filter(Boolean)
}

export function trustedSiteOrigins() {
  return [...new Set(configuredUrls().map((url) => url.origin))]
}

export function configuredSiteUrl() {
  const url = configuredUrls()[0]
  return url ? url.origin : ''
}

// Accepts an allowlisted training path, or an absolute URL on a configured
// site origin. Everything else falls back to the safe account destination.
export function safeReturnPath(value, fallback = DEFAULT_RETURN_PATH) {
  if (typeof value !== 'string') return fallback
  const candidate = value.trim()
  if (!candidate) return fallback

  if (candidate.startsWith('/') && !candidate.startsWith('//')) {
    return trainingReturnPattern.test(candidate) ? candidate : fallback
  }

  try {
    const url = new URL(candidate)
    if (!trustedSiteOrigins().includes(url.origin)) return fallback
    if (url.username || url.password || url.search || url.hash) return fallback
    return trainingReturnPattern.test(url.pathname) ? url.pathname : fallback
  } catch {
    return fallback
  }
}

export function confirmationRedirectUrl(returnPath) {
  const origin = configuredSiteUrl()
  if (!origin) return undefined
  return `${origin}${safeReturnPath(returnPath)}`
}
