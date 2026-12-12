import { screen } from '@testing-library/react'

describe('main', () => {
  it('UI-186 opening /register directly shows the register page', async () => {
    window.history.pushState({}, '', '/register')
    document.body.innerHTML = '<div id="root"></div>'

    await import('./main')

    expect(await screen.findByRole('heading', { name: 'Create an account' })).not.toBeNull()
  })
})
