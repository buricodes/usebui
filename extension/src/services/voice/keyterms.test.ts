import { describe, expect, it } from 'vitest'

import { keytermsFrom } from './keyterms'

describe('keytermsFrom', () => {
  it('starts with Bui and keeps names and code words from the page', () => {
    const terms = keytermsFrom([
      'What is a Servlet?',
      'Apache Tomcat',
      'HttpServlet',
      'doGet and JSP',
    ])
    expect(terms).toEqual(['Bui', 'Servlet', 'Apache', 'Tomcat', 'HttpServlet', 'doGet', 'JSP'])
  })

  it('drops common words, repeats and words too short or too long', () => {
    const terms = keytermsFrom([
      'The Overview',
      'Tomcat tomcat',
      'Go',
      'Supercalifragilisticexpialidocious',
    ])
    expect(terms).toEqual(['Bui', 'Tomcat'])
  })

  it('stops at fifty terms', () => {
    const many = Array.from({ length: 80 }, (_, index) => `Term${index}`)
    expect(keytermsFrom(many)).toHaveLength(50)
  })
})
