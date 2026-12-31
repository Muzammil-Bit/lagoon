import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { TEMPLATES } from '../src/mermaid/templates'

const shape = (page: Page, name: string) => page.locator(`.react-flow__node[aria-label="${name}"]`)
const undo = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true })
const line = (page: Page, text: string) => page.locator('.cm-line').filter({ hasText: text })
const openCode = (page: Page) => page.getByRole('button', { name: 'Code', exact: true }).click()
const drawing = (page: Page) => page.locator('.drawing')

async function centre(page: Page, name: string) {
  const box = (await shape(page, name).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}
async function dragTo(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 2, from.y + 1)
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 })
  await page.mouse.move(to.x, to.y, { steps: 4 })
  await page.mouse.up()
}
/** Pulls a connection out of the right side of a shape. */
async function pull(page: Page, name: string, to: { x: number; y: number }) {
  await shape(page, name).hover()
  const box = (await shape(page, name).locator('.react-flow__handle-right').boundingBox())!
  await dragTo(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, to)
}
async function paste(page: Page, text: string) {
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.evaluate((code) => {
    const data = new DataTransfer()
    data.setData('text/plain', code)
    document.activeElement!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  }, text)
}
async function start(page: Page, name: string) {
  await page.getByRole('button', { name: 'New diagram', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name, exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

let errors: string[]
test.beforeEach(async ({ page }) => {
  errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => ['error', 'warning'].includes(message.type()) && errors.push(message.text()))
  await page.goto('/')
  await expect(page.locator('.react-flow__node')).toHaveCount(5)
  await expect(page.locator('.react-flow__edge')).toHaveCount(5)
  await expect(page.locator('.percent')).toHaveText('110%')
})
test.afterEach(() => expect(errors).toEqual([]))

test('drags a shape as one undo step, with a guide', async ({ page }) => {
  const from = await centre(page, 'Sign in')
  const target = await centre(page, 'Shipping details')
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 2, from.y + 1)
  await page.mouse.move(target.x - 20, from.y + 120, { steps: 6 })
  await page.mouse.move(target.x + 4, from.y + 120, { steps: 4 })
  await expect(page.locator('.guide.x')).toBeVisible()
  await page.mouse.up()
  expect(Math.abs((await centre(page, 'Sign in')).x - target.x)).toBeLessThan(2)
  // What Mermaid drew has to be exactly under the area that was dragged.
  const text = (await drawing(page).getByText('Sign in', { exact: true }).boundingBox())!
  expect(Math.abs(text.x + text.width / 2 - (await centre(page, 'Sign in')).x)).toBeLessThan(3)
  await undo(page).click()
  await expect(undo(page)).toBeDisabled()
  await expect.poll(async () => Math.abs((await centre(page, 'Sign in')).x - from.x)).toBeLessThan(0.5)
})

test('connects by dropping on a shape or on empty canvas', async ({ page }) => {
  await pull(page, 'Sign in', await centre(page, 'Save order'))
  await expect(page.locator('.react-flow__edge')).toHaveCount(6)
  await expect(page.locator('.react-flow__node')).toHaveCount(5)
  const order = await centre(page, 'Save order')
  await pull(page, 'Save order', { x: order.x + 60, y: order.y + 180 })
  await expect(page.getByLabel('Shape text')).toBeFocused()
  await page.keyboard.type('Email receipt')
  await page.keyboard.press('Enter')
  await expect(shape(page, 'Email receipt')).toBeVisible()
  await expect(page.locator('.react-flow__edge')).toHaveCount(7)
  await openCode(page)
  await expect(line(page, 'login --> order')).toBeVisible()
  await expect(line(page, 'order --> step1')).toBeVisible()
})

test('places, renames, reshapes, colours and deletes', async ({ page }) => {
  await page.keyboard.press('d')
  await page.mouse.click(300, 560)
  await page.keyboard.type('In stock?')
  await page.keyboard.press('Enter')
  await expect(shape(page, 'In stock?')).toBeVisible()
  expect(Math.abs((await centre(page, 'In stock?')).x - 300)).toBeLessThan(2)
  await openCode(page)
  await shape(page, 'In stock?').click()
  await page.getByRole('button', { name: 'Change shape' }).click()
  await page.getByRole('option', { name: 'Database' }).click()
  await expect(line(page, 'choice1[(In stock?)]')).toBeVisible()
  await page.getByRole('button', { name: 'Change shape' }).click()
  await page.getByRole('option', { name: 'Documents' }).click()
  await expect(line(page, 'shape: docs')).toBeVisible()
  await page.getByRole('button', { name: 'Colour' }).click()
  await page.getByRole('button', { name: 'Green' }).click()
  await expect(line(page, 'style choice1 fill:#dcfce7')).toBeVisible()
  await page.keyboard.press('Delete')
  await expect(shape(page, 'In stock?')).toHaveCount(0)
  await expect(line(page, 'choice1')).toHaveCount(0)
})

test('changes a line’s text and style', async ({ page }) => {
  await openCode(page)
  const label = (await drawing(page).getByText('Yes', { exact: true }).boundingBox())!
  const at = [label.x + label.width / 2, label.y + label.height / 2] as const
  await page.mouse.dblclick(...at)
  await expect(page.getByLabel('Connection label')).toBeFocused()
  await page.keyboard.type('Sure')
  await page.keyboard.press('Enter')
  await expect(line(page, '-->|Sure| ship')).toBeVisible()
  await page.getByRole('button', { name: 'Line style' }).click()
  await page.getByRole('button', { name: 'Dotted line' }).click()
  await page.getByRole('button', { name: 'Circle end' }).click()
  await expect(line(page, 'member -.-o|Sure| ship')).toBeVisible()
})

test('groups shapes, moves the group and ungroups', async ({ page }) => {
  await openCode(page)
  await shape(page, 'Shipping details').click()
  await shape(page, 'Save order').click({ modifiers: ['ControlOrMeta'] })
  await page.getByRole('button', { name: 'Group', exact: true }).click()
  await page.keyboard.type('Delivery')
  await page.keyboard.press('Enter')
  await expect(line(page, 'subgraph group1 [Delivery]')).toBeVisible()
  const group = shape(page, 'Delivery, group')
  await expect(group).toBeVisible()
  const before = await centre(page, 'Save order')
  const box = (await group.boundingBox())!
  await dragTo(page, { x: box.x + 8, y: box.y + 8 }, { x: box.x + 8, y: box.y + 128 })
  await expect.poll(async () => (await centre(page, 'Save order')).y - before.y).toBeGreaterThan(80)
  await page.getByRole('button', { name: 'Ungroup' }).click()
  await expect(line(page, 'subgraph')).toHaveCount(0)
  await expect(page.locator('.react-flow__node')).toHaveCount(5)
})

test('turns the diagram and tidies it up', async ({ page }) => {
  await shape(page, 'Sign in').click()
  const before = await centre(page, 'Sign in')
  await page.keyboard.press('ArrowDown')
  await expect.poll(async () => (await centre(page, 'Sign in')).y - before.y).toBeGreaterThan(5)
  await page.getByRole('button', { name: 'Tidy up' }).click()
  await expect.poll(async () => Math.abs((await centre(page, 'Sign in')).y - before.y)).toBeLessThan(1)
  await page.getByRole('button', { name: 'Design', exact: true }).click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Top to bottom' }).click()
  await expect.poll(async () => (await centre(page, 'Save order')).y - (await centre(page, 'Cart opened')).y).toBeGreaterThan(200)
})

test('types code, undoes it from the editor and reports mistakes', async ({ page }) => {
  await openCode(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type('  order --> mail[Email]')
  await expect(shape(page, 'Email')).toBeVisible()
  await page.waitForTimeout(1000)
  await page.keyboard.type('\n  %% remember this\n  x[')
  await expect(page.locator('.message.error')).toContainText('Line')
  await expect(page.locator('.notice')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Step', exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(page.locator('.message.error')).toHaveCount(0)
  await expect(line(page, 'mail[Email]')).toBeVisible()
})

test('keeps work after a reload', async ({ page }) => {
  await page.getByLabel('Diagram name').fill('My flow')
  await shape(page, 'Save order').dblclick()
  await page.keyboard.type('Store it')
  await page.keyboard.press('Enter')
  await expect(shape(page, 'Store it')).toBeVisible()
  await expect(page.locator('.save')).toHaveText('Saved')
  await page.reload()
  await expect(shape(page, 'Store it')).toBeVisible()
  await expect(page.getByLabel('Diagram name')).toHaveValue('My flow')
})

test('keeps a list of diagrams', async ({ page }) => {
  await start(page, 'Sequence diagram')
  const list = page.getByRole('navigation', { name: 'Diagrams' })
  const row = (name: string) => list.locator('.row').filter({ has: page.getByText(name, { exact: true }) })
  await expect(drawing(page).getByText('Check password')).toBeVisible()
  await expect(list.locator('.row')).toHaveCount(2)

  await row('Checkout flow').locator('.row-open').click()
  await expect(shape(page, 'Sign in')).toBeVisible()
  await page.goBack()
  await expect(drawing(page).getByText('Check password')).toBeVisible()

  await row('Checkout flow').hover()
  await page.getByRole('button', { name: 'Options for Checkout flow' }).click()
  await list.getByRole('button', { name: 'Rename' }).click()
  await page.keyboard.type('Shop')
  await page.keyboard.press('Enter')
  await expect(row('Shop')).toBeVisible()

  await page.getByRole('button', { name: 'Options for Shop' }).click()
  await list.getByRole('button', { name: 'Duplicate' }).click()
  await expect(page.getByLabel('Diagram name')).toHaveValue('Shop copy')
  await page.getByRole('button', { name: 'Options for Shop copy' }).click()
  await list.getByRole('button', { name: 'Delete' }).click()
  await expect(list.locator('.row')).toHaveCount(2)
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click()
  await expect(list.locator('.row')).toHaveCount(3)
  await expect(page.getByLabel('Diagram name')).toHaveValue('Shop copy')
  await page.reload()
  await expect(page.getByLabel('Diagram name')).toHaveValue('Shop copy')
})

test('starts from a blank flowchart', async ({ page }) => {
  await start(page, 'Blank flowchart')
  await expect(page.locator('.react-flow__node')).toHaveCount(0)
  // Drawn and in view, so that the view no longer moves by itself.
  await expect(page.locator('.percent')).toHaveText('100%')
  await page.keyboard.press('r')
  await page.mouse.click(700, 400)
  await page.keyboard.type('First')
  await page.keyboard.press('Enter')
  await expect(shape(page, 'First')).toBeVisible()
  expect(Math.abs((await centre(page, 'First')).x - 700)).toBeLessThan(2)
})

test('opens every type of diagram from the gallery', async ({ page }) => {
  test.setTimeout(60_000)
  for (const { name, type } of TEMPLATES) {
    await start(page, name)
    await expect(page.locator('.row')).not.toHaveCount(0)
    await expect(page.getByLabel('Diagram name'), type).toHaveValue(new RegExp(`^${name.replace(/[()]/g, '\\$&')}`))
    await expect(page.locator('.drawing svg'), type).toBeVisible()
    await expect(page.locator('.notice'), type).toHaveCount(0)
    const box = (await page.locator('.drawing').boundingBox())!
    const stage = (await page.locator('.stage').boundingBox())!
    expect(box.x, type).toBeGreaterThanOrEqual(stage.x)
    expect(box.y + box.height, type).toBeLessThanOrEqual(stage.y + stage.height)
  }
})

test('moves shapes in a class diagram and renames one everywhere', async ({ page }) => {
  await start(page, 'Class diagram')
  await openCode(page)
  const title = drawing(page).getByText('Order', { exact: true })
  await expect(title).toBeVisible()
  await page.waitForTimeout(300)
  const from = (await title.boundingBox())!
  await dragTo(page, { x: from.x + 5, y: from.y + 5 }, { x: from.x + 125, y: from.y + 45 })
  const to = (await title.boundingBox())!
  expect(to.x - from.x).toBeGreaterThan(90)
  await page.mouse.dblclick(to.x + to.width / 2, to.y + to.height / 2)
  await expect(page.locator('.text-editor')).toBeFocused()
  await page.keyboard.type('Basket')
  await page.keyboard.press('Enter')
  await expect(line(page, 'class Basket')).toBeVisible()
  await expect(line(page, 'Order')).toHaveCount(0)
  await expect(drawing(page).getByText('Basket', { exact: true })).toBeVisible()
  await undo(page).click()
  await expect(title).toBeVisible()
})

test('changes text in a sequence diagram, pans it and finds its code', async ({ page }) => {
  await start(page, 'Sequence diagram')
  await openCode(page)
  const message = drawing(page).getByText('Check password')
  await expect(message).toBeVisible()
  await page.waitForTimeout(300)
  await message.click()
  await expect.poll(() => page.evaluate(() => document.querySelectorAll('.cm-selectionBackground').length)).toBeGreaterThan(0)
  await message.dblclick()
  await page.keyboard.type('Verify password')
  await page.keyboard.press('Enter')
  await expect(line(page, 'App->>API: Verify password')).toBeVisible()
  const before = (await drawing(page).boundingBox())!
  const actor = (await drawing(page).getByText('API', { exact: true }).first().boundingBox())!
  await dragTo(page, { x: actor.x - 15, y: actor.y }, { x: actor.x - 75, y: actor.y + 50 })
  expect((await drawing(page).boundingBox())!.x).toBeLessThan(before.x - 30)
})

test('suggests code for the type being written', async ({ page }) => {
  await start(page, 'Sequence diagram')
  await openCode(page)
  await page.waitForTimeout(1000)
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type('  par')
  await expect(page.locator('.cm-tooltip-autocomplete')).toContainText('participant')
})

test('downloads SVG, PNG and Mermaid files that open', async ({ page }) => {
  const get = async (item: string) => {
    await page.getByRole('button', { name: 'Export' }).click()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: item }).click()
    const file = await download
    return { name: file.suggestedFilename(), data: await readFile(await file.path()) }
  }
  const svg = await get('Download SVG')
  expect(svg.name).toBe('Checkout flow.svg')
  const problem = await page.evaluate(
    (text) => new DOMParser().parseFromString(text, 'image/svg+xml').querySelector('parsererror')?.textContent ?? null,
    svg.data.toString(),
  )
  expect(problem).toBeNull()
  expect(svg.data.toString()).toContain('Shipping details')
  const png = await get('Download PNG')
  expect(png.data.subarray(1, 4).toString()).toBe('PNG')
  expect(png.data.length).toBeGreaterThan(5000)
  const code = await get('Download Mermaid file')
  expect(code.name).toBe('Checkout flow.mmd')
  expect(code.data.toString()).toContain('flowchart LR')
})

test('shows a pasted diagram of another type, whole', async ({ page }) => {
  await openCode(page)
  await paste(page, 'graph TD\n  a[Plan] --> b{Good?}\n  b -->|Yes| c[(Store)]\n  b -->|No| a\n  c --> d([End here])\n')
  await expect(page.locator('.react-flow__node')).toHaveCount(4)
  for (const name of ['Plan', 'Good?', 'Store', 'End here']) await expect(shape(page, name)).toBeInViewport({ ratio: 0.99 })
  expect((await centre(page, 'Store')).y).toBeGreaterThan((await centre(page, 'Plan')).y)
  await paste(page, 'pie\n  "Cats" : 3\n  "Dogs" : 5\n')
  await expect(drawing(page).getByText('Dogs')).toBeInViewport({ ratio: 0.99 })
})

test('puts a diagram with its own theme on the paper that theme needs', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  const colours = () =>
    page.evaluate(() => [
      getComputedStyle(document.querySelector('.canvas')!).backgroundColor,
      getComputedStyle(document.querySelector('.react-flow')!).backgroundColor,
      getComputedStyle(document.querySelector('.zoom')!).color,
    ])
  await expect.poll(colours).toEqual(['rgb(22, 22, 24)', 'rgba(0, 0, 0, 0)', 'rgb(241, 241, 243)'])
  await openCode(page)
  await paste(page, '---\nconfig:\n  theme: forest\n---\nflowchart LR\n  a --> b\n')
  await expect.poll(colours).toEqual(['rgb(255, 255, 255)', 'rgba(0, 0, 0, 0)', 'rgb(17, 17, 17)'])
})

test('adds the next step, and lets Mermaid arrange it', async ({ page }) => {
  await shape(page, 'Save order').click()
  await page.getByRole('button', { name: 'Next step' }).click()
  await expect(page.getByLabel('Shape text')).toBeFocused()
  await page.keyboard.type('Email receipt')
  await page.keyboard.press('Enter')
  await expect(shape(page, 'Email receipt')).toBeInViewport({ ratio: 0.99 })
  await expect(page.getByRole('button', { name: 'Tidy up' })).toBeDisabled()
  await page.keyboard.press('n')
  await expect(page.getByLabel('Shape text')).toBeFocused()
  await page.keyboard.press('Escape')
  await openCode(page)
  await expect(line(page, 'order --> step1')).toBeVisible()
  await expect(line(page, 'step1 --> step2')).toBeVisible()
})

test('changes a shape and a line in the design panel', async ({ page }) => {
  await page.getByRole('button', { name: 'Design', exact: true }).click()
  await shape(page, 'Sign in').click()
  const panel = page.getByRole('complementary', { name: 'Design' })
  await expect(page.locator('.selection-bar')).toHaveCount(0)
  await panel.getByLabel('Text', { exact: true }).last().fill('')
  await page.keyboard.type('Log in now', { delay: 30 })
  await expect(shape(page, 'Log in now')).toBeVisible()
  await expect(panel.getByRole('textbox', { name: 'Text' })).toHaveValue('Log in now')
  await page.keyboard.press('Enter')
  await panel.getByRole('button', { name: 'All shapes' }).click()
  await panel.getByLabel('Search shapes').fill('data')
  await panel.getByRole('option', { name: 'Database', exact: true }).click()
  await panel.getByRole('button', { name: 'Green' }).click()
  await openCode(page)
  await expect(line(page, 'login[(Log in now)]')).toBeVisible()
  await expect(line(page, 'style login fill:#dcfce7')).toBeVisible()
  for (let i = 0; i < 3; i++) await undo(page).click()
  await expect(undo(page)).toBeDisabled()
  await expect(line(page, 'login[Sign in]')).toBeVisible()
})

test('drags a shape from the toolbar onto the canvas', async ({ page }) => {
  await page.getByRole('button', { name: 'Decision', exact: true }).dragTo(page.locator('.canvas'), { targetPosition: { x: 200, y: 500 } })
  await expect(page.getByLabel('Shape text')).toBeFocused()
  await page.keyboard.type('Paid?')
  await page.keyboard.press('Enter')
  const area = (await page.locator('.canvas').boundingBox())!
  const at = await centre(page, 'Paid?')
  expect(Math.abs(at.x - area.x - 200)).toBeLessThan(3)
  expect(Math.abs(at.y - area.y - 500)).toBeLessThan(3)
})

test('keeps the diagram whole when a panel opens, unless the view was moved', async ({ page }) => {
  await openCode(page)
  for (const name of ['Cart opened', 'Save order']) await expect(shape(page, name)).toBeInViewport({ ratio: 0.99 })
  await expect(page.locator('.percent')).not.toHaveText('110%')
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.waitForTimeout(400)
  const zoomed = await page.locator('.percent').textContent()
  await page.getByRole('button', { name: 'Hide inspector' }).click()
  await page.waitForTimeout(400)
  await expect(page.locator('.percent')).toHaveText(zoomed!)
})

test('works on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 })
  await page.reload()
  await shape(page, 'Cart opened').click()
  const bar = (await page.locator('.selection-bar').boundingBox())!
  expect(bar.x).toBeGreaterThanOrEqual(0)
  expect(bar.x + bar.width).toBeLessThanOrEqual(390)
  await page.getByRole('button', { name: 'Design', exact: true }).click()
  await expect(shape(page, 'Cart opened')).toBeInViewport({ ratio: 0.99 })
  await page.getByRole('button', { name: 'Hide inspector' }).click()
  await page.getByRole('button', { name: 'Diagrams', exact: true }).click()
  await page.locator('.row-open').first().click()
  await expect(page.getByRole('navigation', { name: 'Diagrams' })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

/** Presses "Tidy up" after a move and records where the shape is on every frame. */
async function tidyAndWatch(page: Page) {
  await shape(page, 'Sign in').click()
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowDown')
  await page.waitForTimeout(400)
  return page.evaluate(async () => {
    const tops: number[] = []
    const node = () => document.querySelector('.react-flow__node[aria-label="Sign in"]')!.getBoundingClientRect().top
    tops.push(node())
    ;[...document.querySelectorAll('button')].find((b) => b.textContent === 'Tidy up')!.click()
    for (const end = performance.now() + 500; performance.now() < end; ) {
      await new Promise(requestAnimationFrame)
      tops.push(node())
    }
    return tops
  })
}
const between = (tops: number[]) => tops.filter((t) => t < tops[0] - 3 && t > tops.at(-1)! + 3).length

test('glides shapes into place', async ({ page }) => {
  const tops = await tidyAndWatch(page)
  expect(tops[0] - tops.at(-1)!).toBeGreaterThan(60)
  expect(between(tops)).toBeGreaterThan(2)
})

test('moves nothing by itself for people who asked for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const tops = await tidyAndWatch(page)
  expect(tops[0] - tops.at(-1)!).toBeGreaterThan(60)
  expect(between(tops)).toBe(0)
  await page.getByRole('button', { name: 'Hide diagrams' }).click()
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
})

test('finishes a glide when the code gets a mistake halfway', async ({ page }) => {
  await openCode(page)
  await paste(page, 'flowchart LR\n  a[One] --> b[Two]\n  c[Three]\n')
  await expect(shape(page, 'Three')).toBeVisible()
  await page.waitForTimeout(400)
  // Shapes have no names while the code is broken, only ids.
  const from = async (a: string, b: string) => {
    const [p, q] = await Promise.all([a, b].map(async (id) => (await page.locator(`.react-flow__node[data-id="${id}"]`).boundingBox())!))
    return { x: q.x - p.x, y: q.y - p.y }
  }
  const before = await from('a', 'b')
  const turned = 'flowchart TB\n  a[One] --> b[Two]\n  b --> c[Three]\n'
  await paste(page, turned)
  await expect.poll(async () => (await from('a', 'b')).y - before.y, { intervals: [10] }).toBeGreaterThan(5)
  await paste(page, `${turned}  x[`)
  await expect(page.locator('.notice')).toBeVisible()
  await page.waitForTimeout(600)
  const broken = await from('a', 'c')
  await paste(page, turned)
  await expect(page.locator('.notice')).toHaveCount(0)
  await page.waitForTimeout(600)
  const whole = await from('a', 'c')
  expect(Math.abs(broken.x - whole.x)).toBeLessThan(2)
  expect(Math.abs(broken.y - whole.y)).toBeLessThan(2)
})

const commands = (page: Page) => page.getByRole('dialog', { name: 'Commands' })
async function command(page: Page, search: string, name: string) {
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type(search)
  await expect(commands(page).getByRole('option', { selected: true }).locator('.command-name')).toHaveText(name)
  await page.keyboard.press('Enter')
  await expect(commands(page)).toHaveCount(0)
}

test('runs commands from the command bar', async ({ page }) => {
  await command(page, 'database', 'Add database')
  await expect(page.getByLabel('Shape text')).toBeFocused()
  await page.keyboard.type('Orders')
  // Also opens while text is being typed, and keeps that text.
  await command(page, 'right sidebar', 'Toggle inspector')
  await openCode(page)
  await expect(line(page, '[(Orders)]')).toBeVisible()
  await shape(page, 'Sign in').click()
  await command(page, 'green', 'Colour it green')
  await expect(line(page, 'style login fill:#dcfce7')).toBeVisible()
  await command(page, 'next', 'Add next step')
  await expect(page.getByLabel('Shape text')).toBeFocused()
  await page.keyboard.press('Escape')
  await page.locator('.cm-content').click()
  await command(page, 'top to', 'Turn top to bottom')
  await expect(line(page, 'flowchart TB')).toBeVisible()
})

test('finds and starts diagrams from the command bar', async ({ page }) => {
  await command(page, 'new seq', 'New Sequence diagram')
  await expect(page.getByLabel('Diagram name')).toHaveValue('Sequence diagram')
  await command(page, 'checkout', 'Checkout flow')
  await expect(shape(page, 'Sign in')).toBeVisible()
  await command(page, 'rename', 'Rename diagram')
  await page.keyboard.type('Shop')
  await expect(page.getByLabel('Diagram name')).toHaveValue('Shop')
  await page.keyboard.press('Enter')
  await command(page, 'new diagram', 'New diagram')
  await expect(page.getByRole('dialog', { name: 'New diagram' })).toBeVisible()
})

test('moves through the command bar with the keyboard and closes it', async ({ page }) => {
  await page.getByRole('button', { name: 'Commands' }).click()
  const options = commands(page).getByRole('option')
  await expect(options.first()).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('ArrowDown')
  await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect(options.last()).toHaveAttribute('aria-selected', 'true')
  await expect(options.last()).toBeInViewport()
  await page.keyboard.type('zzz')
  await expect(commands(page)).toContainText('Nothing matches')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await expect(commands(page)).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+k')
  await expect(commands(page)).toBeVisible()
  await page.keyboard.press('ControlOrMeta+k')
  await expect(commands(page)).toHaveCount(0)
  await expect(undo(page)).toBeDisabled()
})

test('toggles the inspector and the sidebar from the command bar', async ({ page }) => {
  const parts = {
    'Toggle inspector': page.locator('.panel'),
    'Toggle sidebar': page.getByRole('navigation', { name: 'Diagrams' }),
  }
  for (const [name, part] of Object.entries(parts)) {
    const open = await part.count()
    await command(page, name.toLowerCase(), name)
    await expect(part).toHaveCount(1 - open)
    await command(page, name.toLowerCase(), name)
    await expect(part).toHaveCount(open)
  }
})

test('toggles the sidebar with the keyboard, also while typing', async ({ page }) => {
  const sidebar = page.getByRole('navigation', { name: 'Diagrams' })
  await page.keyboard.press('ControlOrMeta+b')
  await expect(sidebar).toHaveCount(0)
  await openCode(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+b')
  await expect(sidebar).toBeVisible()
  await expect(page.locator('.cm-content')).toBeFocused()
  await expect(undo(page)).toBeDisabled()
})

test('is still when the page loads, and slides the sides only after that', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 })
  await page.evaluate(() => localStorage.clear())
  await page.addInitScript(() => {
    const seen: string[] = []
    Object.assign(window, { seen })
    document.addEventListener('animationstart', (event) => (event.target as Element).closest('#preloader') || seen.push(event.animationName), true)
  })
  await page.reload()
  const design = page.getByRole('complementary', { name: 'Design' })
  await expect(design).toBeVisible()
  await expect(shape(page, 'Sign in')).toBeVisible()
  await page.waitForTimeout(500)
  const seen = () => page.evaluate(() => (window as unknown as { seen: string[] }).seen)
  expect(await seen()).toEqual([])
  await page.keyboard.press('ControlOrMeta+b')
  await expect(page.locator('.list')).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+b')
  await expect.poll(seen).toEqual(['slide-out', 'slide-in'])
})

test('clears the text of a shape, in the panel and on the canvas', async ({ page }) => {
  await page.getByRole('button', { name: 'Design', exact: true }).click()
  await shape(page, 'Sign in').click()
  const field = page.getByRole('complementary', { name: 'Design' }).getByRole('textbox', { name: 'Text' })
  await field.fill('')
  await expect(drawing(page).getByText('Sign in', { exact: true })).toHaveCount(0)
  await field.blur()
  await expect(field).toHaveValue('')
  await field.fill('Log in')
  await expect(shape(page, 'Log in')).toBeVisible()
  await shape(page, 'Save order').dblclick()
  await page.keyboard.press('Delete')
  await page.keyboard.press('Enter')
  await expect(drawing(page).getByText('Save order', { exact: true })).toHaveCount(0)
  await expect(page.locator('.react-flow__node')).toHaveCount(5)
  await undo(page).click()
  await expect(shape(page, 'Save order')).toBeVisible()
})

test('starts in the search field when all shapes open', async ({ page }) => {
  const field = page.getByLabel('Search shapes')
  await page.getByRole('button', { name: 'More shapes' }).click()
  await expect(field).toBeFocused()
  await page.keyboard.type('queue')
  await page.locator('.shape-list').getByRole('option', { name: 'Queue' }).click()
  await page.mouse.click(700, 600)
  await expect(page.getByLabel('Shape text')).toBeFocused()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Change shape' }).click()
  await expect(field).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(field).toHaveCount(0)
  await page.getByRole('button', { name: 'Design', exact: true }).click()
  await page.getByRole('button', { name: 'All shapes' }).click()
  await expect(field).toBeFocused()
})

test('searches the diagrams from the keyboard', async ({ page }) => {
  await start(page, 'Sequence diagram')
  await start(page, 'Gantt chart')
  await expect(page.getByLabel('Diagram name')).toHaveValue('Gantt chart')
  const field = page.getByLabel('Search diagrams', { exact: true })
  const rows = page.locator('.row')
  await page.keyboard.press('ControlOrMeta+/')
  await expect(field).toBeFocused()
  await page.keyboard.type('seq')
  await expect(rows).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Diagram name')).toHaveValue('Sequence diagram')
  await expect(rows).toHaveCount(3)

  // With the sidebar closed it opens first, and nothing typed is lost.
  await page.keyboard.press('ControlOrMeta+b')
  await expect(page.locator('.list')).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+/')
  await page.keyboard.type('zzz')
  await expect(field).toHaveValue('zzz')
  await expect(page.locator('.list')).toContainText('No diagram matches “zzz”')
  await page.keyboard.press('Escape')
  await expect(rows).toHaveCount(3)
  await page.keyboard.press('Escape')
  await expect(field).not.toBeFocused()

  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.press('ControlOrMeta+/')
  await expect(commands(page)).toHaveCount(0)
  await expect(field).toBeFocused()

  // In the code it still turns a line into a comment.
  await openCode(page)
  await page.waitForTimeout(1000)
  await line(page, 'actor User').click()
  await page.keyboard.press('ControlOrMeta+/')
  await expect(line(page, '%% actor User')).toBeVisible()
})

test('highlights the first shape found and picks it with Enter', async ({ page }) => {
  const highlighted = page.locator('.shape-list').getByRole('option', { selected: true })
  await page.getByRole('button', { name: 'More shapes' }).click()
  await expect(highlighted).toHaveCount(0)
  await page.keyboard.type('data')
  await expect(highlighted).toHaveAccessibleName('Database')
  await page.keyboard.press('ArrowRight')
  await expect(highlighted).toHaveAccessibleName('Data store')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Enter')
  await expect(page.locator('.shape-picker')).toHaveCount(0)
  await expect(page.locator('.placing-hint')).toContainText('Database')
  await page.mouse.click(700, 600)
  await page.keyboard.type('Orders')
  await page.keyboard.press('Enter')
  await expect(shape(page, 'Orders')).toBeVisible()

  await page.getByRole('button', { name: 'Change shape' }).click()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowRight')
  await expect(highlighted).toHaveAccessibleName('Circle')
  await page.keyboard.press('Enter')
  await openCode(page)
  await expect(line(page, '((Orders))')).toBeVisible()
})

test('toggles the inspector with the keyboard, also while typing code', async ({ page }) => {
  const inspector = page.locator('.panel')
  await page.keyboard.press('ControlOrMeta+i')
  await expect(page.getByRole('complementary', { name: 'Design' })).toBeVisible()
  await openCode(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+i')
  await expect(inspector).toHaveCount(0)
  // It comes back as it was left.
  await page.keyboard.press('ControlOrMeta+i')
  await expect(page.getByRole('complementary', { name: 'Code' })).toBeVisible()
  await expect(undo(page)).toBeDisabled()
})

test('leaves only the canvas and its controls in zen mode, and hides those too', async ({ page }) => {
  const header = page.locator('.header')
  const sidebar = page.locator('.list')
  const inspector = page.locator('.panel')
  const controls = page.locator('.toolbar')
  await page.keyboard.press('ControlOrMeta+i')
  await expect(inspector).toBeVisible()
  await command(page, 'zen', 'Zen mode')
  for (const part of [header, sidebar, inspector]) await expect(part).toHaveCount(0)
  await expect(page.getByRole('toolbar', { name: 'Tools' })).toHaveCount(1)
  await expect(page.locator('.zoom')).toBeVisible()

  // The diagram can still be changed.
  await shape(page, 'Sign in').click()
  await expect(page.locator('.selection-bar')).toBeVisible()
  await page.keyboard.press('h')
  for (const part of [controls, page.locator('.zoom'), page.locator('.selection-bar')]) await expect(part).toHaveCount(0)
  await page.keyboard.press('Delete')
  await expect(shape(page, 'Sign in')).toHaveCount(0)
  await page.getByRole('button', { name: 'Show controls' }).click()
  await controls.getByRole('button', { name: 'Undo' }).click()
  await expect(shape(page, 'Sign in')).toBeVisible()

  // The sides open when asked for, without being remembered for later.
  await page.keyboard.press('ControlOrMeta+b')
  await expect(sidebar).toBeVisible()
  await page.keyboard.press('ControlOrMeta+b')
  await expect(sidebar).toHaveCount(0)

  // Escape first lets go of what is selected.
  await shape(page, 'Sign in').click()
  await page.keyboard.press('Escape')
  await expect(page.locator('.selection-bar')).toHaveCount(0)
  await expect(header).toHaveCount(0)
  await page.keyboard.press('Escape')
  for (const part of [header, sidebar, inspector]) await expect(part).toBeVisible()
  await expect(controls.getByRole('button', { name: 'Leave zen mode' })).toHaveCount(0)

  await page.keyboard.press('z')
  await expect(header).toHaveCount(0)
  await command(page, 'rename', 'Rename diagram')
  await expect(page.getByLabel('Diagram name')).toBeFocused()
  await page.keyboard.type('zh')
  await expect(page.getByLabel('Diagram name')).toHaveValue('zh')
})

test('fits the zen mode controls on a small phone', async ({ page }) => {
  await page.keyboard.press('z')
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 640 })
    const boxes = await page.locator('.toolbar button').evaluateAll((all) => all.map((b) => b.getBoundingClientRect().toJSON() as DOMRect))
    expect(boxes).toHaveLength(10)
    boxes.forEach((box, i) => {
      expect(box.left).toBeGreaterThanOrEqual(i ? boxes[i - 1].right - 0.5 : 8)
      expect(box.right).toBeLessThanOrEqual(width - 8)
      expect(box.width).toBeGreaterThan(26)
    })
  }
  await page.getByRole('button', { name: 'Leave zen mode' }).click()
  await expect(page.locator('.header')).toBeVisible()
})

test('keeps the toolbar clear of everything else at the bottom', async ({ page }) => {
  const box = async (selector: string) => (await page.locator(selector).boundingBox())!
  const clear = async (one: string, other: string) => {
    const [a, b] = [await box(one), await box(other)]
    return a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y
  }
  await openCode(page)
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type('a --> [')
  await expect(page.locator('.notice')).toBeVisible()
  for (const width of [920, 1100, 1300, 1500]) {
    await page.setViewportSize({ width, height: 640 })
    expect(await clear('.toolbar', '.zoom'), `with a mistake, ${width} wide`).toBe(true)
  }
  await page.keyboard.press('ControlOrMeta+z')
  await expect(page.locator('.notice')).toHaveCount(0)
  for (const width of [920, 1100, 1300, 1500]) {
    await page.setViewportSize({ width, height: 640 })
    expect(await clear('.toolbar', '.zoom'), `${width} wide`).toBe(true)
    await page.getByRole('button', { name: 'More shapes' }).click()
    const [menu, stage] = [await box('.panel-popup'), await box('.stage')]
    expect(menu.x).toBeGreaterThanOrEqual(stage.x)
    expect(menu.x + menu.width).toBeLessThanOrEqual(stage.x + stage.width)
    expect(menu.y).toBeGreaterThanOrEqual(stage.y)
    await page.keyboard.press('Escape')
  }
  await page.getByRole('button', { name: 'Decision' }).click()
  expect(await clear('.toolbar', '.placing-hint')).toBe(true)
})

test('holds still while Shift is held, and selects by dragging', async ({ page }) => {
  const before = await centre(page, 'Sign in')
  const drawn = await drawing(page).boundingBox()
  await page.keyboard.down('Shift')
  await expect(page.locator('.react-flow__pane.selection')).toBeVisible()
  expect(await centre(page, 'Sign in')).toEqual(before)
  expect(await drawing(page).boundingBox()).toEqual(drawn)
  // Around "Sign in" and "Shipping details".
  const box = (await shape(page, 'Sign in').boundingBox())!
  const other = (await shape(page, 'Shipping details').boundingBox())!
  await page.mouse.move(box.x - 12, other.y - 60)
  await page.mouse.down()
  await page.mouse.move(other.x + other.width + 15, box.y + box.height + 40, { steps: 8 })
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await expect(page.locator('.react-flow__node.selected')).toHaveCount(2)
  expect(await centre(page, 'Sign in')).toEqual(before)
  await expect(undo(page)).toBeDisabled()
})

test('links to the repository from the header', async ({ page }) => {
  await page.goto('/')
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 760 })
    const link = page.getByRole('link', { name: 'Star Lagoon on GitHub' })
    await expect(link).toBeInViewport({ ratio: 1 })
    await expect(link).toHaveAttribute('href', 'https://github.com/Muzammil-Bit/lagoon')
    await expect(page.getByRole('button', { name: 'Export' })).toBeInViewport({ ratio: 1 })
  }
})

test('shows a preloader until the fonts are there and the diagram is drawn', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((done) => (release = done))
  await page.route('**/*.woff2', async (route) => {
    await held
    await route.continue()
  })
  await page.reload({ waitUntil: 'commit' })
  const preloader = page.getByRole('progressbar', { name: 'Loading Lagoon' })
  await expect(preloader).toBeVisible()
  await page.waitForTimeout(1000)
  await expect(preloader).toBeVisible()
  await expect(page.locator('.app')).toHaveCount(0)
  release()
  await expect(page.locator('#preloader')).toHaveCount(0)
  await expect(shape(page, 'Sign in')).toBeVisible()
  expect(await page.evaluate(() => document.fonts.check("14px 'Geist Variable'", 'a'))).toBe(true)
})

test('opens without its fonts when they cannot be loaded', async ({ page }) => {
  await page.route('**/*.woff2', (route) => route.abort())
  await page.reload()
  await expect(page.locator('#preloader')).toHaveCount(0)
  await expect(shape(page, 'Sign in')).toBeVisible()
  // The browser reports each blocked font. Anything else is still a mistake.
  errors = errors.filter((error) => !error.includes('ERR_FAILED'))
})

test('gets only the fonts it needs', async ({ page }) => {
  const fonts = new Set<string>()
  page.on('request', (request) => request.url().includes('.woff2') && fonts.add(request.url().split('/').pop()!.split('-wght')[0]))
  await page.reload()
  await expect(page.locator('#preloader')).toHaveCount(0)
  await expect(page.locator('kbd').first()).toBeVisible()
  await page.waitForTimeout(500)
  expect([...fonts].sort()).toEqual(['gabarito-latin', 'geist-latin', 'geist-mono-latin', 'inter-latin'])
})
