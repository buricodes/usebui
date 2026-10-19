import { describe, expect, it, vi } from 'vitest'

vi.mock('@/browser/dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/browser/dom')>()),
  isVisible: () => true,
}))

const { formSoFar } = await import('./formValues')

describe('formSoFar', () => {
  it('lists what is already filled on the form, never secrets or the field itself', () => {
    document.body.innerHTML = `<form>
      <input aria-label="Product Name" value="Pro">
      <input aria-label="Description" value="">
      <input type="password" aria-label="Password" value="hunter2">
      <select aria-label="Category"><option value="">Pick</option><option value="saas" selected>SaaS</option></select>
      <div><span>Price</span><input id="price" placeholder="10.99"></div>
    </form>`
    const price = document.getElementById('price')!
    expect(formSoFar(price)).toEqual([
      { label: 'Product Name', value: 'Pro' },
      { label: 'Category', value: 'SaaS' },
    ])
  })

  it('is empty outside a form', () => {
    document.body.innerHTML = '<input id="lone" aria-label="Search">'
    expect(formSoFar(document.getElementById('lone'))).toEqual([])
  })
})
