const renderUrl = process.env.REALKYC_RENDER_URL?.trim()
const rewrites = []

if (renderUrl) {
  const render = new URL(renderUrl)
  if (render.protocol !== 'https:' || render.username || render.password || render.pathname !== '/' || render.search || render.hash) {
    throw new Error('REALKYC_RENDER_URL must be an HTTPS origin without a path.')
  }
  rewrites.push({ source: '/api/:path*', destination: `${render.origin}/api/:path*` })
}

rewrites.push({ source: '/:path((?!api(?:/|$)|assets(?:/|$)).*)', destination: '/index.html' })

export const config = {
  framework: 'vite',
  installCommand: 'npm ci',
  buildCommand: 'npm run build',
  outputDirectory: 'build',
  rewrites,
  headers: [{
    source: '/(.*)',
    headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(self)' },
    ],
  }],
}
