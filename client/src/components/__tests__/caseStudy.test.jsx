import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ProjectDetails from '../ProjectDetails'

const project = { title: 'Demo', description: 'What it is.', tags: ['React'] }

describe('project case study', () => {
  it('shows only the parts that are filled in, plus the image', () => {
    render(
      <ProjectDetails
        project={{ ...project, role: 'Solo project', outcome: 'Shipped.', image: { src: '/projects/demo.webp', alt: 'The dashboard' } }}
        onClose={() => {}}
      />,
    )
    expect(screen.getAllByRole('term').map((term) => term.textContent)).toEqual(['My role', 'Outcome'])
    expect(screen.getByText('Solo project')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'The dashboard' })).toHaveAttribute('src', '/projects/demo.webp')
  })

  it('adds nothing to a project without one', () => {
    render(<ProjectDetails project={project} onClose={() => {}} />)
    expect(screen.queryByRole('term')).not.toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })
})
