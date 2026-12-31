import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

// Registration allows 5 attempts a minute per IP, and these tests already use all 5. A new test needs another way to log in

const heading = (page: Page, name: string) => page.getByRole('heading', { name })
const publishButton = (page: Page) => page.getByRole('button', { name: 'Publish and start the auction' })

async function fillRegistration(page: Page) {
  const user = { email: `${randomUUID()}@example.com`, password: 'correct horse' }
  await page.getByLabel('Name').fill('Asha')
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Password').fill(user.password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible()
  return user
}

async function createDraft(page: Page, title: string) {
  await page.getByRole('link', { name: 'Sell', exact: true }).click()
  // Browse has a Category field too, and using it would cancel the move to this page
  await expect(heading(page, 'List an item')).toBeVisible()
  await page.getByLabel('Category').selectOption('art')
  await page.getByLabel('Title').fill(title)
  await page.getByLabel('Description').fill('Oil on canvas')
  await page.getByLabel('Artist').fill('Asha')
  await page.getByLabel('Starting price').fill('1,250.05')
  await page.getByLabel('Minimum increase').fill('10')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(heading(page, title)).toBeVisible()
}

test('a user registers, stays logged in after a reload, and logs out', async ({ page }) => {
  await page.goto('/register')
  await fillRegistration(page)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible()

  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible()
})

test('a visitor can browse, and Sell asks for a login and then continues', async ({ page }) => {
  await page.goto('/')
  await expect(heading(page, 'Up for auction')).toBeVisible()
  await page.getByRole('link', { name: 'Sell', exact: true }).click()
  await expect(heading(page, 'Log in')).toBeVisible()

  await page.getByRole('link', { name: 'Create an account' }).click()
  await fillRegistration(page)
  await expect(heading(page, 'List an item')).toBeVisible()
})

test('a seller creates, edits and publishes a listing, and a visitor finds it', async ({ page, browser }) => {
  await page.goto('/register')
  await fillRegistration(page)
  const word = `w${randomUUID().slice(0, 8)}`
  await createDraft(page, `Tpyo ${word}`)
  await expect(page.getByText('₹1,250.05')).toBeVisible()

  await page.getByRole('link', { name: 'Edit' }).click()
  await expect(page.getByLabel('Starting price')).toHaveValue('1250.05')
  await page.getByLabel('Title').fill(`Typo ${word}`)
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(heading(page, `Typo ${word}`)).toBeVisible()

  await publishButton(page).click()
  await expect(page.getByText(/^Ends /)).toBeVisible()
  await expect(publishButton(page)).toBeHidden()

  const visitor = await (await browser.newContext()).newPage()
  await visitor.goto('/')
  await visitor.getByLabel('Search').fill(word)
  await visitor.getByRole('button', { name: 'Search' }).click()
  await visitor.getByRole('link', { name: `Typo ${word}` }).click()
  await expect(visitor.getByText(/^Ends /)).toBeVisible()
  await expect(publishButton(visitor)).toBeHidden()
})

test('publishing in one tab: the other tab changes to the live listing', async ({ page, context }) => {
  await page.goto('/register')
  await fillRegistration(page)
  await createDraft(page, 'Two tabs')
  const otherTab = await context.newPage()
  await otherTab.goto(page.url())
  await expect(publishButton(otherTab)).toBeVisible()

  await publishButton(page).click()
  await expect(page.getByText(/^Ends /)).toBeVisible()
  await publishButton(otherTab).click()
  await expect(otherTab.getByText(/^Ends /)).toBeVisible()
  await expect(publishButton(otherTab)).toBeHidden()
})

test('a draft disappears after logging out, and when the session ends by itself', async ({ page, context }) => {
  await page.goto('/register')
  const user = await fillRegistration(page)
  await createDraft(page, 'Secret draft')
  const draftUrl = page.url()
  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(heading(page, "This listing can't be shown")).toBeVisible()
  await expect(heading(page, 'Secret draft')).toBeHidden()

  await page.getByRole('link', { name: 'Log in' }).click()
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Password').fill(user.password)
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page).toHaveURL(draftUrl)
  await expect(heading(page, 'Secret draft')).toBeVisible()

  // An expired access token can't be waited for, so the server gets one it refuses, and the refresh cookie is gone
  await context.clearCookies()
  await page.route('**/api/v1/listings/**', (route) => {
    const headers = route.request().headers()
    if (headers.authorization) headers.authorization = 'Bearer expired'
    return route.continue({ headers })
  })
  await publishButton(page).click()
  await expect(heading(page, "This listing can't be shown")).toBeVisible()
  await expect(heading(page, 'Secret draft')).toBeHidden()
  await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible()
})
