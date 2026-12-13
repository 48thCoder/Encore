import { expect, test, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { MongoClient } from 'mongodb'
import { uri } from '../server/database.ts'

const name = process.env.UI_TEST_DB!
if (!/^encore_ui_[a-f0-9]{32}$/.test(name)) throw new Error('Invalid UI test database')
const client = new MongoClient(uri)
const db = client.db(name)
const python = process.env.PYTHON || (process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python')
const manage = (...args: string[]) => execFileSync(python, ['tools/manage.py', ...args], {
  env: { ...process.env, DB_NAME: name }, windowsHide: true
})

test.beforeAll(() => { manage('seed') })
test.afterAll(async () => {
  await db.dropDatabase()
  await client.close()
})

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

async function screenshot(page: Page, label: string) {
  if (!process.env.CAPTURE) return
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: 'docs/' + label + '.png', animations: 'disabled', fullPage: label === 'discover' })
}

async function register(page: Page, email: string) {
  await page.goto('/')
  if (email.startsWith('maya')) await screenshot(page, 'login')
  await button(page, 'Create account').click()
  await page.getByLabel('Full name').fill('Maya Rao')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('a demo password')
  await button(page, 'Create account').click()
  await expect(page.getByRole('heading', { name: 'Sunset Sessions' })).toBeVisible()
}

test('login artwork and form fit the viewport on laptops and desktops', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [[1024, 600], [1366, 650], [1440, 900], [1920, 1080]]) {
    await page.setViewportSize({ width, height })
    await expect(page.locator('.auth-art')).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.auth form')).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.auth-art img')).toHaveCSS('object-fit', 'contain')
  }
})

test('discover, search, book two tickets, then cancel and restore the seats', async ({ page }) => {
  await register(page, 'maya@example.org')
  await expect(button(page, 'Manage')).toHaveCount(0)
  await expect(button(page, 'Sold out')).toBeDisabled()
  await screenshot(page, 'discover')
  await button(page, 'Next event').click()
  await expect(page.getByRole('heading', { name: 'Off Script' }).first()).toBeVisible()
  await button(page, 'Previous event').click()
  const search = page.getByRole('searchbox')
  await search.fill('Bengaluru')
  await expect(page.getByRole('article')).toHaveCount(1)
  await search.clear()
  await button(page, 'Filters').click()
  await page.getByLabel('Venue').fill('Mumbai')
  await page.getByLabel('Maximum price').fill('500')
  await button(page, 'Apply filters').click()
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(page.getByText('Off Script', { exact: true })).toBeVisible()
  await button(page, 'Clear filters').click()
  await button(page, 'Book tickets').click()
  await button(page, 'Increase tickets').click()
  await expect(page.getByRole('dialog')).toContainText('₹1,998')
  await screenshot(page, 'booking')
  await button(page, 'Confirm booking').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button(page, 'My bookings').click()
  await expect(page.getByText('Confirmed', { exact: true })).toBeVisible()
  await screenshot(page, 'history')
  await button(page, 'Cancel').click()
  await button(page, 'Cancel booking').click()
  await expect(page.getByText('Cancelled', { exact: true })).toBeVisible()
  await expect(button(page, 'Cancel')).toHaveCount(0)
  expect((await db.collection('events').findOne({ eventCode: 'JAZZ-01' }))?.seatsAvailable).toBe(48)
})

test('login after promotion and manage events on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await register(page, 'admin@example.org')
  await screenshot(page, 'mobile')
  manage('admin', 'admin@example.org')
  await button(page, 'Account').click()
  await button(page, 'Sign out').click()
  await page.getByLabel('Email address').fill('admin@example.org')
  await page.getByLabel('Password', { exact: true }).fill('a demo password')
  await button(page, 'Sign in').click()
  await button(page, 'Manage').click()
  await expect(page.getByRole('article')).toHaveCount(7)
  await screenshot(page, 'manage')
  await button(page, 'Add event').click()
  for (const [label, value] of Object.entries({
    'Event name': 'New show', 'Event code': 'NEW-01', Venue: 'Cafe', Category: 'Music',
    'Date and time': '2038-01-01T18:00', 'Ticket price': '210', 'Available seats': '35'
  })) await page.getByLabel(label, { exact: true }).fill(value)
  await button(page, 'Create event').click()
  const event = page.getByRole('article').filter({ hasText: 'NEW-01' })
  await event.getByRole('button', { name: 'Edit' }).click()
  await page.getByLabel('Event name').fill('Updated show')
  await button(page, 'Save changes').click()
  await expect(event).toContainText('Updated show')
  await event.getByRole('button', { name: 'Add seats' }).click()
  await page.getByLabel('Seats to add').fill('5')
  await page.getByRole('dialog').getByRole('button', { name: 'Add seats' }).click()
  await expect(event).toContainText('40 seats')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await event.getByRole('button', { name: 'Delete' }).click()
  await button(page, 'Delete event').click()
  await expect(event).toHaveCount(0)
})

test('an open catalogue disables booking when the featured event starts', async ({ page }) => {
  await page.clock.install()
  await register(page, 'clock@example.org')
  const event = await db.collection('events').findOne({ eventCode: 'JAZZ-01' })
  await expect(button(page, 'Book tickets')).toBeEnabled()
  await page.clock.setFixedTime(event!.startsAt)
  await expect(button(page, 'Started')).toBeDisabled()
  await button(page, 'Comedy').click()
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(page.getByRole('article')).toContainText('Off Script')
})

for (const seats of [1, 2]) {
  const outcome = seats === 1 ? 'disables confirmation when sold out' : 'allows a smaller order on retry'
  test('checkout refreshes after another buyer takes a seat and ' + outcome, async ({ page, request }) => {
    const name = 'Checkout race ' + seats
    const { insertedId: eventId } = await db.collection('events').insertOne({
      name, eventCode: 'RACE-' + seats, venue: 'Delhi', category: 'Music',
      startsAt: new Date(Date.now() + 30 * 86400000), pricePaise: 1200, seatsAvailable: seats
    })
    try {
      await register(page, 'customer' + seats + '@example.org')
      const card = page.getByRole('article').filter({ hasText: name })
      await card.getByRole('button', { name: 'Book', exact: true }).click()
      const dialog = page.getByRole('dialog')
      await expect(dialog).toContainText(seats + ' left')
      if (seats === 2) await button(page, 'Increase tickets').click()

      const other = await request.post('/api/auth/register', {
        data: { name: 'Another buyer', email: 'other' + seats + '@example.org', password: 'a demo password' }
      })
      expect(other.status()).toBe(201)
      const purchase = await request.post('/api/events/' + eventId + '/book', {
        headers: { Authorization: 'Bearer ' + (await other.json()).token }, data: { tickets: 1 }
      })
      expect(purchase.status()).toBe(201)

      const confirm = button(page, 'Confirm booking')
      await confirm.click()
      await expect(dialog).toContainText(seats === 1 ? /0 left|sold out/i : '1 left')
      await expect(confirm).toBeDisabled()
      expect(await db.collection('bookings').countDocuments({ eventId })).toBe(1)
      if (seats === 2) {
        await button(page, 'Decrease tickets').click()
        await expect(confirm).toBeEnabled()
        await confirm.click()
        await expect(dialog).toHaveCount(0)
        expect(await db.collection('bookings').countDocuments({ eventId })).toBe(2)
      }
      expect((await db.collection('events').findOne({ _id: eventId }))?.seatsAvailable).toBe(0)
    } finally {
      await db.collection('bookings').deleteMany({ eventId })
      await db.collection('events').deleteOne({ _id: eventId })
    }
  })
}
