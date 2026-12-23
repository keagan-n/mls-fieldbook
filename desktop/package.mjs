import { packager } from '@electron/packager'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  appendFile,
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import config from './package.json' with { type: 'json' }

const root = resolve(import.meta.dirname, '..')
const fixture = process.argv.includes('--fixture')
const smoke = process.argv.includes('--smoke')
const testing = smoke || fixture
const portable = process.argv.includes('--portable')
const encryptedTest = fixture && !portable && process.argv.includes('--encrypted-library')
const product = portable ? 'MLS Fieldbook Portable' : 'MLS Fieldbook'
const platform = process.argv.includes('--windows') ? 'win32' : process.platform
const arch = process.argv.includes('--x64') ? 'x64' : process.arch
const mac = platform === 'darwin'
if (portable && !mac && platform !== 'win32') throw Error('Portable targets are macOS and Windows')
const updates =
  !portable &&
  !testing &&
  !process.argv.includes('--local') &&
  ((mac && ['arm64', 'x64'].includes(arch)) || (platform === 'win32' && arch === 'x64'))
// Intel smoke tests can also run on Apple silicon with Rosetta installed.
const translated = mac && process.arch === 'arm64' && arch === 'x64'
if (testing && (platform !== process.platform || (arch !== process.arch && !translated)))
  throw Error('Smoke tests require a compatible host')
if (testing && translated) execFileSync('/usr/bin/arch', ['-x86_64', '/usr/bin/true'])
const scratch = await mkdtemp(join(tmpdir(), 'fieldbook-stage-'))
const source = join(scratch, 'app')
const out = testing ? await mkdtemp(join(tmpdir(), 'fieldbook-check-')) : join(root, 'release')
const dist = join(root, 'dist')
const links = new Set()
async function stage(path) {
  const input = join(dist, path)
  if (!(await lstat(input)).isFile()) throw Error('Expected regular build file: ' + path)
  await copyFile(input, join(source, 'web', path))
}
try {
  await mkdir(join(source, 'web', 'assets'), { recursive: true })
  if (fixture) {
    await writeFile(
      join(source, 'web', 'index.html'),
      '<!doctype html><div id="root"></div><script type="module" src="./assets/test.js"></script>',
    )
    await writeFile(
      join(source, 'web', 'assets', 'test.js'),
      'document.getElementById("root").textContent = "MLS Fieldbook fixture"',
    )
  } else {
    for (const dir of [dist, join(dist, 'assets')]) {
      if (!(await lstat(dir)).isDirectory()) throw Error('Expected a local Vite build directory: ' + dir)
    }
    await stage('index.html')
    for (const name of await readdir(join(dist, 'assets'))) {
      if (
        /^(?:[a-f0-9]{32}\.webp|bank\.json|catalog\.enc)$|\.(?:mlsbooks|mlsstudy|mlsbase|pdf|br)$/i.test(
          name,
        )
      ) {
        throw Error('Private library files must stay outside the renderer build')
      }
      if (/^[\w.-]+\.(js|css|woff2?|png|svg|webp|jpe?g)$/i.test(name) && !name.startsWith('.')) {
        await stage('assets/' + name)
      }
    }
  }
  if (!fixture) {
    const data = JSON.parse(await readFile(join(root, 'app', 'generated.json'), 'utf8'))
    for (const entry of [...data.cases, ...data.lessons, { sources: [...data.guide, ...data.amtGuide] }])
      for (const [, url] of entry.sources) {
        const link = new URL(url)
        if (link.protocol !== 'https:' || link.username || link.password || link.port)
          throw Error('Invalid reference')
        links.add(link.href)
      }
    await copyFile(join(root, 'THIRD_PARTY_NOTICES.txt'), join(source, 'THIRD_PARTY_NOTICES.txt'))
  }
  await writeFile(join(source, 'links.json'), JSON.stringify([...links]))
  await copyFile(join(import.meta.dirname, 'main.cjs'), join(source, 'main.cjs'))
  const library = [
    'portableAccess.cjs',
    'portableBooks.cjs',
    ...(portable ? [] : ['bookAccess.cjs', 'privateBooks.cjs', 'transfer.cjs']),
  ]
  for (const file of [
    'preload.cjs',
    'libraryIPC.cjs',
    'renderRegion.cjs',
    'draw.mjs',
    'studyBase.cjs',
    'studyLinks.json',
    ...library,
  ]) {
    await copyFile(join(import.meta.dirname, file), join(source, file))
  }
  const pdf = join(root, 'node_modules', 'pdfjs-dist')
  for (const file of ['pdf.min.mjs', 'pdf.worker.min.mjs']) {
    await copyFile(join(pdf, 'build', file), join(source, file))
  }
  await copyFile(join(pdf, 'LICENSE'), join(source, 'PDFJS-LICENSE'))
  if (updates) {
    await mkdir(join(source, 'updates'))
    for (const file of [
      'public.pem',
      'feed.cjs',
      'controller.cjs',
      'transport.cjs',
      'install.cjs',
      'bind.cjs',
    ]) {
      await copyFile(join(import.meta.dirname, 'updates', file), join(source, 'updates', file))
    }
  }
  if (testing)
    await appendFile(
      join(source, 'main.cjs'),
      '\n' +
        (await readFile(
          join(
            import.meta.dirname,
            smoke ? 'smoke.cjs' : encryptedTest ? 'fixture.cjs' : 'portableFixture.cjs',
          ),
          'utf8',
        )),
    )
  await writeFile(
    join(source, 'package.json'),
    JSON.stringify({
      name: portable ? 'mls-fieldbook-portable' : 'mls-fieldbook',
      productName: product,
      ...(portable ? { fieldbookPortable: true } : {}),
      version: config.version,
      fieldbookUpdates: updates,
      main: 'main.cjs',
    }),
  )
  const [folder] = await packager({
    dir: source,
    out,
    platform,
    arch,
    name: product,
    icon: mac
      ? join(import.meta.dirname, 'Fieldbook.icns')
      : platform === 'win32'
        ? join(import.meta.dirname, 'Fieldbook.ico')
        : undefined,
    appBundleId:
      'io.github.keagan-n.mls-fieldbook' + (portable ? '.portable' : '') + (testing ? '.fixture' : ''),
    electronVersion: config.devDependencies.electron,
    asar: true,
    prune: false,
    overwrite: true,
  })
  const app = join(folder, product + '.app')
  if (mac) {
    // A Mac download contains just the app bundle. Keep runtime notices with it.
    for (const name of ['LICENSE', 'LICENSES.chromium.html']) {
      await copyFile(join(folder, name), join(app, 'Contents/Resources', name))
    }
    if (updates) {
      const helper = join(app, 'Contents/MacOS/Fieldbook Updater')
      execFileSync(
        'cc',
        [
          '-arch',
          arch === 'arm64' ? 'arm64' : 'x86_64',
          '-mmacosx-version-min=12.0',
          '-fobjc-arc',
          '-framework',
          'Foundation',
          '-Wall',
          '-Werror',
          '-O2',
          '-o',
          helper,
          join(import.meta.dirname, 'updates/swap.m'),
        ],
        { stdio: 'inherit' },
      )
      execFileSync('codesign', ['--force', '--sign', '-', helper], { stdio: 'inherit' })
    }
    execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], {
      stdio: 'inherit',
    })
    execFileSync('codesign', ['--verify', '--strict', '--deep', app], {
      stdio: 'inherit',
    })
    console.log('Local ad hoc signature verified:', app)
  } else console.log('Local unsigned build:', folder)
  if (portable && !testing) {
    const target = platform + '-' + arch
    execFileSync(process.execPath, [join(import.meta.dirname, 'verify.mjs'), target, '--portable'], {
      stdio: 'inherit',
    })
    const name = 'MLS-Fieldbook-Portable-' + target + '.zip'
    const temp = await mkdtemp(join(out, '.zip-'))
    try {
      const archive = join(temp, name)
      if (mac) execFileSync('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', app, archive])
      else
        execFileSync(process.platform === 'win32' ? 'python' : 'python3', [
          '-m',
          'zipfile',
          '-c',
          archive,
          folder,
        ])
      await rename(archive, join(out, name))
      console.log('Portable archive:', join(out, name))
    } finally {
      await rm(temp, { recursive: true, force: true })
    }
  }
  if (testing) {
    const executable = mac
      ? join(app, 'Contents', 'MacOS', product)
      : join(folder, process.platform === 'win32' ? product + '.exe' : product)
    execFileSync(
      executable,
      ['--user-data-dir=' + join(scratch, 'profile'), ...(encryptedTest ? ['--encrypted-library'] : [])],
      {
        stdio: 'inherit',
        timeout: 75000,
      },
    )
  }
} finally {
  if (testing) await rm(out, { recursive: true, force: true })
  await rm(scratch, { recursive: true, force: true })
}
