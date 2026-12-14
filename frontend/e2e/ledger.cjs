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
    await p.clock.install()
    await p.goto(web + '/transactions')
    await login(p, name)
    await run(p, c)
  } finally {
    await c.close()
  }
}
async function draft(p) {
  await button(p, 'New transaction').click()
  const d = p.getByRole('dialog')
  await d.getByLabel('Amount').fill('25.75')
  await d.getByLabel('Counterparty IBAN').fill('DE89370400440532013000')
  await d.getByLabel('Description').fill('Review draft')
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
    await check('Negative amounts show an error before blur and keep focus on submit', () =>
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
    await check('Account switch clears stale rows and drafts', () =>
      withUser('bob', async (p, c) => {
        const other = await c.newPage()
        await other.goto(web + '/transactions')
        await ready(other)
        await draft(p)
        await button(other, 'Sign out').click()
        await login(other, 'alice')
        // Advance the first tab to its scheduled renewal. No real wait or JWT edits.
        await p.clock.fastForward(14 * 60000 + 15000)
        await p.waitForFunction(
          () =>
            location.pathname === '/login' ||
            document.querySelector('header')?.innerText.includes('alice') ||
            !document.body.innerText.includes('Bob private payment'),
        )
        const data = await p.evaluate(() => ({
          bobRows: document.body.innerText.includes('Bob private payment'),
          draft: document.querySelector('#tx-description')?.value,
        }))
        assert.ok(!data.bobRows && !data.draft, 'prior account data or draft still present')
      }),
    )
    await check('Expired session hides the ledger', () =>
      withUser('bob', async (p, c) => {
        await c.clearCookies()
        await p.clock.fastForward(14 * 60000 + 15000)
        await p.getByText(/Signed in as bob/).waitFor({ state: 'hidden' })
        assert.ok(
          !(await p.locator('body').innerText()).includes('Bob private payment'),
          'expired tab still shows rows',
        )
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
    await check('Failed sign-out stays locked until a successful retry', () =>
      withUser('bob', async (p) => {
        await p.route('**/api/auth/logout', (route) => route.abort('internetdisconnected'))
        await button(p, 'Sign out').click()
        await button(p, 'Retry sign out').waitFor()
        await p.reload()
        await button(p, 'Retry sign out').waitFor()
        await p.unroute('**/api/auth/logout')
        await button(p, 'Retry sign out').click()
        await p.getByLabel('Username').waitFor()
        await p.reload()
        await p.getByLabel('Username').waitFor()
      }),
    )
    await check('Retry after a lost response keeps the original entry', () =>
      withUser('alice', async (p) => {
        let recorded
        await p.route(
          '**/api/transactions',
          async (route) => {
            const response = await route.fetch()
            recorded = (await response.json()).id
            await route.abort('failed')
          },
          { times: 1 },
        )
        await draft(p)
        await button(p, 'Record transaction').click()
        await p.getByRole('alert').waitFor()
        assert.ok(await p.getByLabel('Description', { exact: true }).isDisabled())
        const result = p.waitForResponse(
          (r) => r.url().endsWith('/api/transactions') && r.request().method() === 'POST',
        )
        await button(p, 'Retry original transaction').click()
        const retry = await result
        assert.equal(retry.status(), 200)
        assert.equal((await retry.json()).id, recorded)
        await p.getByRole('dialog').waitFor({ state: 'hidden' })
        await p.getByRole('cell', { name: 'Review draft', exact: true }).waitFor()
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
    await check('Out-of-range offset returns client error', async () => {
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
      const result = await write('CLF', '1000000000.0000', reference)
      assert.equal(result.status, 201)
      await withUser('alice', async (p) => {
        const sheet = p.getByRole('region', { name: 'Transaction history' })
        for (const width of [320, 768, 1024, 1280]) {
          await p.setViewportSize({ width, height: 800 })
          const row = sheet.getByRole(width < 1024 ? 'listitem' : 'row').filter({ hasText: reference })
          assert.match(await row.innerText(), /1,000,000,000\.0000/)
          assert.ok(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth), 'overflow at ' + width)
          if (width === 320) {
            const cell = await row.getByText(reference).boundingBox()
            assert.ok(cell.width > width * 0.8, 'amount squeezed the reference')
          }
        }
      })
    })
    await check('Concurrent replay records once', async () => {
      const key = randomUUID()
      const batch = await Promise.all(
        Array.from({ length: 8 }, () => write('EUR', '9.53', 'Replay check', key)),
      )
      assert.equal(batch.filter((r) => r.status === 201).length, 1)
      assert.equal(batch.filter((r) => r.status === 200).length, 7)
      const ids = await Promise.all(batch.map(async (r) => (await r.json()).id))
      assert.ok(ids[0] && new Set(ids).size === 1)
    })
    await check('Currency filter resets paging and preserves MGA decimals', async () => {
      const r = await write('MGA', '10.50', 'Review decimal check')
      assert.equal(r.status, 201, 'MGA fixture must be accepted for this check')
      assert.equal((await r.json()).amount, '10.50')
      await withUser('alice', async (p) => {
        const row = p.getByRole('row').filter({ hasText: 'Review decimal check' })
        const value = await row.locator('td:last-child').innerText()
        assert.ok(value === '10.50', 'Chrome displayed ' + value + ' for 10.50 MGA')
        await button(p, 'Next page').click()
        await p.waitForURL((url) => url.searchParams.get('page') === '2')
        await ready(p)
        await p.getByLabel('Filter by currency').selectOption('MGA')
        await p.waitForURL(/currency=MGA/)
        await p.reload()
        await ready(p)
        assert.equal(await p.getByRole('row').count(), 2)
        assert.equal(new URL(p.url()).searchParams.has('page'), false)
        assert.equal(await row.locator('td:last-child').innerText(), '10.50')
        assert.equal(await p.getByLabel('Filter by currency').inputValue(), 'MGA')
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
