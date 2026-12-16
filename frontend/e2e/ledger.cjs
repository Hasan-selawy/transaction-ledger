// End-to-end regression checks. Uses a unique disposable Compose project and only seeded accounts.
const { chromium } = require('playwright-core')
const { execFileSync } = require('node:child_process')
const { randomUUID } = require('node:crypto')
const { resolve } = require('node:path')
const assert = require('node:assert/strict')

const root = resolve(__dirname, '../..')
const project = 'ledger-review-' + randomUUID().slice(0, 12)
const env = {
  ...process.env,
  WEB_PORT: '',
  BACKEND_PORT: '',
  LEDGER_DEMO_DATA: ',classpath:db/demo',
  LEDGER_COOKIE_SECURE: 'false',
  LEDGER_JWT_SECRET: '',
  DB_PASSWORD: randomUUID(),
}
function compose(...args) {
  return execFileSync('docker', ['compose', '-p', project, '-f', 'docker-compose.yml', ...args], {
    cwd: root,
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    maxBuffer: 8 * 1024 * 1024,
  }).trim()
}
function local(service, port) {
  const addr = compose('port', service, String(port))
  assert.match(addr, /^127\.0\.0\.1:\d+$/, 'Only isolated loopback ports are supported')
  return addr.replace('127.0.0.1', 'http://localhost')
}
async function check(name, run) {
  try {
    await run()
    console.log('PASS ' + name)
  } catch (e) {
    console.error('FAIL ' + name, e)
    process.exitCode = 1
  }
}

let browser, web, api
const button = (page, name) => page.getByRole('button', { name, exact: true })
async function ready(p) {
  await p.getByRole('heading', { name: 'Transactions', exact: true }).waitFor()
  await p.locator('section[aria-busy=false]').waitFor()
  await p.evaluate(() => document.fonts.ready)
}
async function login(p, name) {
  await p.getByLabel('Username').fill(name)
  await p.getByLabel('Password').fill('Password123!')
  await button(p, 'Sign in').click()
  await ready(p)
}
async function withUser(name, run) {
  const c = await browser.newContext({
    viewport: { width: 1366, height: 820 },
    locale: 'en-US',
    timezoneId: 'Asia/Amman',
    reducedMotion: 'reduce',
  })
  c.setDefaultTimeout(12_000)
  try {
    const p = await c.newPage()
    await p.goto(web + '/transactions')
    await login(p, name)
    await run(p, c)
  } finally {
    await c.close()
  }
}
async function draft(p, description = 'Review draft') {
  await button(p, 'New transaction').click()
  await fillDraft(p.getByRole('dialog'), description)
}
async function fillDraft(d, description) {
  await d.getByLabel('Amount').fill('25.75')
  await d.getByLabel('Counterparty IBAN').fill('DE89370400440532013000')
  await d.getByLabel('Description').fill(description)
}
function waitForSave(p) {
  return p.waitForResponse(
    (r) => r.url().endsWith('/api/transactions') && r.request().method() === 'POST',
  )
}

async function retryLostSave(p, { reopen }) {
  const description = reopen ? 'Lost confirmation' : 'Review draft'
  let recorded, key
  await p.route('**/api/transactions', async (route) => {
    key = route.request().headers()['idempotency-key']
    const response = await route.fetch()
    assert.equal(response.status(), 201)
    recorded = (await response.json()).id
    await route.abort('failed')
  }, { times: 1 })
  await draft(p, description)
  await button(p, 'Record transaction').click()
  const dialog = p.getByRole('dialog')
  await dialog.getByRole('alert').waitFor()
  const row = p.getByRole('cell', { name: description, exact: true })
  if (reopen) {
    await button(p, 'Close').click()
    await row.waitFor()
    await button(p, 'New transaction').click()
  }
  assert.equal(await dialog.getByLabel('Description').inputValue(), description)
  assert.ok(await dialog.getByLabel('Amount').isDisabled())
  const result = waitForSave(p)
  await button(p, 'Retry save').click()
  const retry = await result
  assert.ok(key)
  assert.equal(retry.request().headers()['idempotency-key'], key)
  assert.equal(retry.status(), 200)
  assert.equal((await retry.json()).id, recorded)
  await dialog.waitFor({ state: 'hidden' })
  await ready(p)
  await row.waitFor()
  assert.equal(await row.count(), 1)
}

async function run() {
  try {
    console.log('Temporary Docker project', project)
    compose('up', '-d', '--build', '--wait', '--wait-timeout', '180')
    web = local('frontend', 80)
    api = local('backend', 8080)
    const spec = await (await fetch(api + '/v3/api-docs')).json()
    await check('OpenAPI 3.0.x', async () =>
      assert.ok(/^3\.0\./.test(spec.openapi), 'served ' + spec.openapi),
    )
    await check('422 describes Problem Details', async () => {
      const ct = spec.paths['/api/transactions'].post.responses['422'].content
      assert.ok(ct?.['application/problem+json']?.schema, 'missing problem+json schema')
    })
    browser = await chromium.launch({ channel: 'chrome', headless: true })
    await check('Rejects negative amounts as you type', () =>
      withUser('alice', async (p) => {
        await button(p, 'New transaction').click()
        const amount = p.getByLabel('Amount', { exact: true })
        await amount.fill('-25.75')
        await p.getByText('Amount must be positive.', { exact: true }).waitFor()
        assert.ok(await amount.evaluate((el) => document.activeElement === el))
        await button(p, 'Record transaction').click()
        assert.ok(await amount.evaluate((el) => document.activeElement === el))
      }),
    )
    await check('Toolbar clears both dates', () =>
      withUser('alice', async (p) => {
        await p.getByLabel('From', { exact: true }).fill('2020-01-01')
        await p.waitForURL(/from=/)
        await p.getByLabel('To', { exact: true }).fill('2035-12-31')
        await p.waitForURL(/to=/)
        await p
          .getByRole('group', { name: 'Filter by date' })
          .getByRole('button', { name: 'Clear dates' })
          .click()
        await p.waitForFunction(() =>
          Array.from(document.querySelectorAll('input[type=date]')).some((i) => !i.value),
        )
        assert.ok(!/[?&](from|to)=/.test(p.url()), 'a bound remains in the URL')
      }),
    )
    await check('Bob’s draft is discarded if another tab signs in as Alice', () =>
      withUser('bob', async (p, c) => {
        const other = await c.newPage()
        await other.goto(web + '/transactions')
        await ready(other)
        await draft(p)
        await button(other, 'Sign out').click()
        await login(other, 'alice')
        const posts = []
        p.on('request', (request) => {
          if (request.method() === 'POST' && request.url().endsWith('/api/transactions')) posts.push(request)
        })
        await button(p, 'Record transaction').click()
        await p.getByLabel('Username').waitFor()
        assert.equal(posts.length, 1)
        assert.equal(await p.locator('#tx-description').count(), 0)
        assert.ok(!(await p.locator('body').innerText()).includes('Bob private payment'))
      }),
    )
    await check('An expired session returns to sign in', () =>
      withUser('bob', async (p, c) => {
        await c.clearCookies()
        await p.route('**/api/transactions?*', route => route.fulfill({ status: 401 }))
        await p.getByLabel('Filter by currency').selectOption('EUR')
        await p.getByLabel('Username').waitFor()
        assert.ok(!(await p.locator('body').innerText()).includes('Bob private payment'))
      }),
    )
    await check('Offline drawer can be closed', () =>
      withUser('alice', async (p, c) => {
        await draft(p)
        await c.setOffline(true)
        await p.waitForFunction(() => !navigator.onLine)
        const save = button(p, 'Record transaction')
        if (await save.isEnabled()) await save.click()
        await p.keyboard.press('Escape')
        if (await p.getByRole('dialog').isVisible()) {
          assert.ok(await button(p, 'Cancel').isEnabled(), 'Cancel disabled with no connection')
          await button(p, 'Cancel').click()
        }
        await p.getByRole('dialog').waitFor({ state: 'hidden' })
      }),
    )
    await check('Sign out can be retried after a network error', () =>
      withUser('bob', async (p) => {
        await p.route('**/api/auth/logout', route => route.abort('internetdisconnected'), { times: 1 })
        await button(p, 'Sign out').click()
        await p.getByText(/Couldn’t sign out/).waitFor()
        await button(p, 'Sign out').click()
        await p.getByLabel('Username').waitFor()
        await p.reload()
        await p.getByLabel('Username').waitFor()
      }),
    )
    await check('Retrying a save returns the original entry', () =>
      withUser('alice', (p) => retryLostSave(p, { reopen: false })),
    )
    await check('Closing an unconfirmed save refreshes history and preserves the retry', () =>
      withUser('alice', (p) => retryLostSave(p, { reopen: true })),
    )
    await check('Starting a separate entry replaces the unconfirmed draft and key', () =>
      withUser('alice', async (p) => {
        let key
        await p.route('**/api/transactions', async (route) => {
          key = route.request().headers()['idempotency-key']
          await route.fulfill({ status: 503 })
        }, { times: 1 })
        await draft(p)
        await button(p, 'Record transaction').click()
        await button(p, 'Check history').click()
        await button(p, 'New transaction').click()
        await button(p, 'Start new entry').click()
        const dialog = p.getByRole('dialog')
        assert.equal(await dialog.getByLabel('Amount').inputValue(), '')
        assert.equal(await dialog.getByLabel('Description').inputValue(), '')
        await fillDraft(dialog, 'Separate entry')
        const result = waitForSave(p)
        await button(p, 'Record transaction').click()
        const created = await result
        assert.equal(created.status(), 201)
        const nextKey = created.request().headers()['idempotency-key']
        assert.ok(key && nextKey && key !== nextKey)
        await dialog.waitFor({ state: 'hidden' })
      }),
    )
    const res = await fetch(api + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'alice', password: 'Password123!' }),
    })
    assert.equal(res.status, 200)
    const headers = {
      Authorization: 'Bearer ' + (await res.json()).accessToken,
      'Content-Type': 'application/json',
    }
    const tx = api + '/api/transactions'
    await check('Rejects a page beyond the supported range', async () => {
      const bad = await fetch(tx + '?page=107374183&size=20', { headers })
      assert.ok([400, 422].includes(bad.status), 'got HTTP ' + bad.status)
    })
    const write = (currency, amount, description, k = randomUUID()) =>
      fetch(tx, {
        method: 'POST',
        headers: { ...headers, 'Idempotency-Key': k },
        body: JSON.stringify({ currency, amount, description, counterpartyIban: 'DE89370400440532013000' }),
      })
    await check('Full amounts fit at phone, tablet and laptop widths', async () => {
      const reference = 'Q'.repeat(140)
      const result = await write('EUR', '1000000000.00', reference)
      assert.equal(result.status, 201)
      await withUser('alice', async (p) => {
        const sheet = p.getByRole('region', { name: 'Transaction history' })
        for (const width of [320, 768, 1024, 1280]) {
          await p.setViewportSize({ width, height: 800 })
          const row = sheet.getByRole(width < 1024 ? 'listitem' : 'row').filter({ hasText: reference })
          assert.match(await row.innerText(), /1,000,000,000\.00/)
          assert.ok(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth), 'overflow at ' + width)
          if (width === 320) {
            const cell = await row.getByText(reference).boundingBox()
            assert.ok(cell.width > width * 0.8, 'amount squeezed the reference')
          }
        }
      })
    })
    await check('Eight simultaneous retries create one entry', async () => {
      const key = randomUUID()
      const batch = await Promise.all(
        Array.from({ length: 8 }, () => write('EUR', '9.53', 'Replay check', key)),
      )
      assert.equal(batch.filter((r) => r.status === 201).length, 1)
      assert.equal(batch.filter((r) => r.status === 200).length, 7)
      const ids = await Promise.all(batch.map(async (r) => (await r.json()).id))
      assert.ok(ids[0] && new Set(ids).size === 1)
    })
    await check('Filtering by currency returns to the first page', async () => {
      const r = await write('CHF', '10.50', 'Review decimal check')
      assert.equal(r.status, 201)
      assert.equal((await r.json()).amount, '10.50')
      await withUser('alice', async (p) => {
        const row = p.getByRole('row').filter({ hasText: 'Review decimal check' })
        const value = await row.locator('td:last-child').innerText()
        assert.equal(value, '10.50')
        await button(p, 'Next page').click()
        await p.waitForURL((url) => url.searchParams.get('page') === '2')
        await ready(p)
        await p.getByLabel('Filter by currency').selectOption('CHF')
        await p.waitForURL(/currency=CHF/)
        await p.reload()
        await ready(p)
        assert.equal(await p.getByRole('row').count(), 2)
        assert.equal(new URL(p.url()).searchParams.has('page'), false)
        assert.equal(await row.locator('td:last-child').innerText(), '10.50')
        assert.equal(await p.getByLabel('Filter by currency').inputValue(), 'CHF')
        await p.getByLabel('Filter by currency').selectOption('')
        await p.waitForURL((url) => !url.searchParams.has('currency'))
        await ready(p)
        assert.ok((await p.getByRole('row').count()) > 2)
      })
    })
    await check('Demo access token survives backend replacement', async () => {
      compose('up', '-d', '--no-deps', '--force-recreate', '--wait', '--wait-timeout', '180', 'backend')
      const restarted = local('backend', 8080)
      assert.equal((await fetch(restarted + '/api/transactions', { headers })).status, 200)
    })
  } finally {
    try {
      await browser?.close()
    } finally {
      compose('down', '--volumes', '--rmi', 'local')
    }
  }
}
run().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
