import { createServer, isFileLoadingAllowed } from 'vite'
import { expect, test } from 'vitest'

test('development serves application files and blocks private local artifacts', async () => {
  const server = await createServer({
    server: { middlewareMode: true, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  })
  try {
    const config = server.environments.client.config
    const allowed = (name: string) => isFileLoadingAllowed(config, config.root + '/' + name)
    expect(allowed('app/main.tsx')).toBe(true)
    for (const path of [
      'progress/learner.json',
      'MLS-Fieldbook-progress.json',
      'nested/MLS-Fieldbook-backup-example.json',
      'signing.p12',
      'nested/signing.pfx',
      '.env.local',
      'research/document.pdf',
      'tests/output/screenshot.png',
    ]) {
      expect(allowed(path), path).toBe(false)
    }
  } finally {
    await server.close()
  }
})
