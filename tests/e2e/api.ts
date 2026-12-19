import { expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
const root = 'http://localhost:8080'
export async function read(page: Page, path: string) {
  const response = await page.request.get(root + '/api/v1' + path)
  expect(response.status()).toBe(200)
  return response.json()
}
export async function command(
  page: Page,
  path: string,
  data: object,
  key: string = randomUUID(),
  etag?: number,
) {
  const session = await read(page, '/session')
  const res = await page.request.fetch(root + '/api/v1' + path, {
    method: etag ? 'PUT' : 'POST',
    data,
    headers: {
      Origin: root,
      'X-CSRF-Token': session.csrf,
      'Idempotency-Key': key,
      ...(etag ? { 'If-Match': String(etag) } : {}),
    },
  })
  return { status: res.status(), body: await res.json(), key }
}
export async function waitForJob(page: Page, id: string) {
  let value
  await expect
    .poll(
      async () => {
        value = await read(page, '/jobs/' + id)
        return value.status
      },
      { timeout: 15000 },
    )
    .toBe('DONE')
  return (value as unknown as { result: Record<string, unknown> }).result
}
