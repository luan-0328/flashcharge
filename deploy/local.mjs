// Run the packaged local services in the foreground. No daemon or PID files.
import {spawn} from 'node:child_process'
import {join} from 'node:path'
import {once} from 'node:events'
import {readdir} from 'node:fs/promises'
import {createServer} from 'node:net'
import {setTimeout as delay} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'
import {prepareAuth} from './local-auth.mjs'

const java = process.env.JAVA_HOME
  ? join(process.env.JAVA_HOME, 'bin', process.platform === 'win32' ? 'java.exe' : 'java')
  : 'java'
const host = '127.0.0.1'
const test = process.argv.includes('--test')
const auth = test || process.argv.includes('--auth')
const profiles = auth ? 'local,auth' : 'local'
const jvm = ['-Xms128m', '-Xmx256m', '-XX:MaxMetaspaceSize=128m']
const platformVariables = new Set([
  'APPDATA', 'COMSPEC', 'HOME', 'JAVA_HOME', 'LANG', 'LC_ALL', 'LOCALAPPDATA', 'PATH', 'PATHEXT',
  'PROGRAMDATA', 'SYSTEMDRIVE', 'SYSTEMROOT', 'TEMP', 'TMP', 'TMPDIR', 'USERPROFILE', 'WINDIR',
])
const env = Object.fromEntries(Object.entries(process.env)
  .filter(([key]) => platformVariables.has(key.toUpperCase())))
const userPort = test ? 18101 : 8101
const gatewayPort = test ? 18081 : 8080
const services = new Map([['user', userPort], ['gateway', gatewayPort]])
if (process.argv.includes('--all')) {
  for (const [index, name] of ['fleet', 'order', 'dispatch', 'charging'].entries()) {
    services.set(name, userPort + 1 + index)
  }
}

async function prepare([name, port]) {
  const cwd = fileURLToPath(new URL(`../${name}-service/target/`, import.meta.url))
  const jars = (await readdir(cwd)).filter(file => file.endsWith('.jar'))
  if (jars.length !== 1) throw Error(`${cwd} 需要唯一的可执行 JAR，请先执行 Maven package`)
  await checkPort(port)
  return {name, port, cwd, jar: jars[0]}
}

async function checkPort(port) {
  const probe = createServer().listen(port, host)
  await once(probe, 'listening')
  await new Promise(resolve => probe.close(resolve))
}

const controller = new AbortController()
const {signal} = controller
const children = []
for (const event of ['SIGINT', 'SIGTERM']) {
  process.once(event, () => {
    process.exitCode = event === 'SIGINT' ? 130 : 143
    controller.abort()
  })
}

function start(name, executable, args, {input, ...options}) {
  signal.throwIfAborted()
  // Redis can echo the configuration line in a parsing error, including requirepass.
  const stdio = input === undefined ? 'inherit' : ['pipe', 'ignore', 'ignore']
  const child = spawn(executable, args, {...options, stdio, windowsHide: true})
  const closed = once(child, 'close').catch(() => {})
  children.push({child, closed})
  child.once('error', error => controller.abort(Error(`${name} 无法启动（${error.code ?? error.name}）`)))
  child.once('exit', (code, termination) => controller.abort(Error(`${name} 提前退出（${code ?? termination}）`)))
  if (input !== undefined) {
    child.stdin.on('error', error => controller.abort(Error(`${name} 配置写入失败（${error.code ?? error.name}）`)))
    child.stdin.end(input)
  }
}

async function waitForHealth(port, path) {
  const url = `http://${host}:${port}${path}`
  const deadline = Date.now() + 90000
  let reason
  while (Date.now() < deadline) {
    signal.throwIfAborted()
    try {
      const response = await fetch(url, {signal: AbortSignal.any([signal, AbortSignal.timeout(3000)])})
      const body = await response.json()
      if (response.ok && body.status === 'UP') {
        console.log(`UP  ${url}`)
        return
      }
      reason = `HTTP ${response.status} ${body.status}`
    } catch (error) {
      reason = error.message
    }
    await delay(500, undefined, {signal})
  }
  throw Error(`${url} 未就绪 (${reason})`)
}

try {
  const apps = await Promise.all([...services].map(prepare))
  const environmentFor = auth ? await prepareAuth({test, env, signal, checkPort, start}) : () => env
  for (const {cwd, jar, name, port} of apps) {
    const args = [...jvm, '-jar', jar, `--spring.profiles.active=${profiles}`, `--server.address=${host}`,
      `--server.port=${port}`]
    if (name === 'gateway') {
      args.push(`--spring.cloud.discovery.client.simple.instances.user[0].uri=http://${host}:${userPort}`)
    }
    start(name, java, args, {cwd, env: environmentFor(name)})
  }
  await Promise.all(apps.map(({port}) => waitForHealth(port, '/actuator/health/readiness')))
  await waitForHealth(gatewayPort, '/api/v1/health/user')
  if (!process.argv.includes('--check')) {
    console.log('服务已就绪，按 Ctrl+C 停止。')
    await once(signal, 'abort')
    signal.throwIfAborted()
  }
} catch (error) {
  const cause = signal.reason ?? error
  if (cause.name !== 'AbortError') {
    console.error(cause.message)
    process.exitCode = 1
  }
} finally {
  controller.abort()
  for (const {child} of children) child.kill()
  await Promise.all(children.map(({closed}) => closed))
}
