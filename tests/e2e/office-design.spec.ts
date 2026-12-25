import { expect, test, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'

async function checkLabels(page: Page, view: 'library' | 'floor', count: number) {
  const canvas = page.locator('.world canvas')
  await expect(canvas).toHaveAttribute('data-view', view, { timeout: 60000 })
  await expect(canvas).toHaveAttribute('data-settled', 'true', { timeout: 35000 })
  const labels = page.locator('.world [data-anchor]')
  await expect(labels).toHaveCount(count)
  await expect
    .poll(
      () =>
        labels.evaluateAll(nodes => {
          const boxes = nodes.map(el => el.getBoundingClientRect())
          return nodes
            .filter((el, i) => {
              const r = boxes[i]
              const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
              return (
                !el.contains(hit) ||
                r.left < 0 ||
                r.right > innerWidth ||
                boxes.some(
                  (b, j) =>
                    j !== i && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top,
                )
              )
            })
            .map(el => el.getAttribute('data-anchor'))
        }),
      { timeout: 15000 },
    )
    .toEqual([])
}

for (const lang of ['vi', 'en']) {
  test(`All 3D desk and department labels remain usable at 320 px (${lang})`, async ({ page }) => {
    test.skip(process.env.ATOMS_PRIVATE === '1', 'Public demo workspace')
    test.setTimeout(160000)
    await page.setExtraHTTPHeaders({ 'X-Atoms-Sandbox': randomUUID() })
    await page.setViewportSize({ width: 320, height: 690 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/login?lang=' + lang)
    await page.locator('#sign-in button[type=submit]').press('Enter')
    await checkLabels(page, 'library', 6)
    const create = page.locator('.world [data-anchor=vacant]')
    await expect(create).toHaveAccessibleName(lang === 'vi' ? 'Tạo agent' : 'New agent')
    await create.press('Enter')
    // Public Studio opens Pip. The standalone editor opens its Query drawer.
    const prompt = lang === 'vi' ? 'Nhắn cho Query' : 'Message Query'
    await expect(page.locator('.pa-greeting').or(page.getByRole('textbox', { name: prompt }))).toBeVisible()
    await page.goto('/?view=archive&mode=3d&lang=' + lang)
    await checkLabels(page, 'floor', 5)
    await expect(page.locator('.world .tag[data-leader]')).toHaveCount(5)
    await page.locator('.world [data-anchor=architecture]').press('Enter')
    await expect(page.locator('.world .tag.pin:visible')).toHaveCount(2)
  })
}
