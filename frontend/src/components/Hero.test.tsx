import { render, screen } from '@testing-library/react'
import { Hero } from './Hero'

describe('Hero', () => {
  it('UI-194 shows the heading and tagline', () => {
    render(<Hero />)

    expect(screen.queryByRole('heading', { level: 1, name: 'Find your next event' })).not.toBeNull()
    expect(screen.queryByText('Search upcoming events and book your tickets.')).not.toBeNull()
  })
})
