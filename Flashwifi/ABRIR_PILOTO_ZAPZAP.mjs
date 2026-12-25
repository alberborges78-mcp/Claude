import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const check = fileURLToPath(new URL('event-preview/madrugada/pilot-check.mjs', import.meta.url))
const idFormat = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

async function diagnose(credentials) {
  const { ZAPZAP_INSTANCE_ID: id, ZAPZAP_API_KEY: key, ZAPZAP_API_SECRET: secret } = credentials
  let response
  try {
    response = await fetch('https://api.zapzapapi.com/api/v1/instances/' + id, {
      method: 'GET',
      headers: { 'x-api-key': key, 'x-api-secret': secret },
      redirect: 'error',
      signal: AbortSignal.timeout(10000)
    })
  } catch (error) {
    console.log(error.name === 'TimeoutError' ? 'Tempo limite de 10 s.' : 'Falha de rede, TLS ou redirecionamento.')
    return 1
  }

  console.log('Consulta da instância: HTTP ' + response.status)
  if (!response.ok) {
    if ([401, 403].includes(response.status)) console.log('A API recusou a autenticação ou a permissão.')
    if (response.status === 404) console.log('A API não encontrou a instância para este token.')
    return 1
  }

  let data
  try {
    data = await response.json()
  } catch {
    console.log('A API não retornou JSON válido.')
    return 1
  }
  const idMatches = data?.id === id
  const nameMatches = data?.name === 'VENDAS-PRINCIPAL'
  const connected = data?.status === 'CONNECTED'
  console.log(JSON.stringify({
    idConfere: idMatches,
    nomeConfere: nameMatches,
    conectado: connected,
    idNaRaiz: typeof data?.id === 'string',
    nomeNaRaiz: typeof data?.name === 'string',
    estadoNaRaiz: typeof data?.status === 'string',
    envelopeData: !!data?.data && typeof data.data === 'object',
    envelopeInstance: !!data?.instance && typeof data.instance === 'object'
  }))
  return idMatches && nameMatches && connected ? 0 : 1
}

async function start() {
  const mode = process.argv.slice(2)
  if (mode.length && (mode.length !== 1 || !['--diagnostico', '--segundo-teste', '--validacao-final'].includes(mode[0]))) {
    console.error('Opções: --diagnostico, --segundo-teste ou --validacao-final.')
    return 1
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.error('Abra o inicializador em um terminal interativo do Windows.')
    return 1
  }

  // O terminal fornece edição de linha, mas toda a saída do readline é descartada.
  const silent = new Writable({ write(_chunk, _encoding, done) { done() } })
  const input = createInterface({
    input: process.stdin, output: silent, terminal: true, historySize: 0
  })
  const abort = new AbortController()
  input.once('SIGINT', () => abort.abort())
  input.once('close', () => abort.abort())

  const fields = [
    ['ZAPZAP_INSTANCE_ID', 'ID da instância VENDAS-PRINCIPAL'],
    ['ZAPZAP_API_KEY', 'Chave API'],
    ['ZAPZAP_API_SECRET', 'Segredo API']
  ]
  const credentials = {}
  try {
    console.log('Piloto local FlashWiFi. A digitação fica oculta.')
    for (const [name, label] of fields) {
      console.log(label + ' (pressione Enter após digitar ou colar)')
      const value = (await input.question('', { signal: abort.signal })).trim()
      if (!value || (name === 'ZAPZAP_INSTANCE_ID' && !idFormat.test(value))) {
        console.error('Campo vazio ou ID fora do formato esperado. Piloto não iniciado.')
        return 1
      }
      credentials[name] = value
    }
  } catch {
    console.log('Abertura cancelada.')
    return 1
  } finally {
    input.close()
    if (Object.keys(credentials).length !== fields.length) {
      for (const name of Object.keys(credentials)) delete credentials[name]
    }
  }

  if (mode[0] === '--diagnostico') {
    try {
      return await diagnose(credentials)
    } finally {
      for (const [name] of fields) delete credentials[name]
    }
  }

  const trials = new Map([['--segundo-teste', 'ONE_SHOT_RETEST'], ['--validacao-final', 'ONE_SHOT_FINAL']])
  const trial = trials.get(mode[0]) ?? 'ONE_SHOT'
  const childEnv = { ...process.env, ...credentials, FLASHWIFI_07C2_ENABLED: trial }
  const child = spawn(process.execPath, [check, '--abrir'], {
    cwd: root, env: childEnv, stdio: 'inherit', shell: false
  })
  for (const [name] of fields) {
    delete credentials[name]
    delete childEnv[name]
  }

  return await new Promise(resolve => {
    child.once('error', () => {
      console.error('Não foi possível iniciar o verificador do piloto.')
      resolve(1)
    })
    child.once('exit', code => resolve(code ?? 1))
  })
}

process.exitCode = await start()
