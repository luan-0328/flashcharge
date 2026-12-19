// Run the packaged local services in the foreground. No daemon or PID files.
import {spawn} from 'node:child_process'
import {join} from 'node:path'
import {once} from 'node:events'
import {readdir} from 'node:fs/promises'
import {createServer} from 'node:net'
import {setTimeout as delay} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'

const java = process.env.JAVA_HOME
  ? join(process.env.JAVA_HOME, 'bin', process.platform === 'win32' ? 'java.exe' : 'java')
  : 'java'
const host = '127.0.0.1'
const services = new Map([['user', 8101], ['gateway', 8080]])
if (process.argv.includes('--all')) {
  for (const [index, name] of ['fleet', 'order', 'dispatch', 'charging'].entries()) {
    services.set(name, 8102 + index)
  }
}

async function prepare([name, port]) {
  const cwd = fileURLToPath(new URL(`../${name}-service/target/`, import.meta.url))
  const jars = (await readdir(cwd)).filter(file => file.endsWith('.jar'))
  if (jars.length !== 1) throw Error(`${cwd} 需要唯一的可执行 JAR，请先执行 clean verify`)
  const probe = createServer().listen(port, host)
  await once(probe, 'listening')
  await new Promise(resolve => probe.close(resolve))
  return {name, port, cwd, jar: jars[0]}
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
  for (const {cwd, jar, name} of apps) {
    const child = spawn(java, ['-jar', jar, '--spring.profiles.active=local',
      '--server.address=' + host], {cwd, stdio: 'inherit', windowsHide: true})
    children.push(child)
    child.once('error', error => controller.abort(error))
    child.once('exit', code => controller.abort(Error(`${name} 提前退出 (${code})`)))
  }
  await Promise.all(apps.map(({port}) => waitForHealth(port, '/actuator/health/readiness')))
  await waitForHealth(8080, '/api/v1/health/user')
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
  for (const child of children) child.kill()
}
