import { describe, expect, it } from 'vitest'
import { FAQ } from '../app/utils/faq'
import { sentenceCount } from '../app/utils/guideHints'

const all = Object.values(FAQ).flat()

describe('questions fréquentes', () => {
  it('répondent en deux phrases au plus', () => {
    for (const item of all) expect(sentenceCount(item.answer), item.question).toBeLessThanOrEqual(2)
  })
  it('ont des questions uniques (elles servent de clé à l’affichage)', () => {
    expect(new Set(all.map(i => i.question)).size).toBe(all.length)
  })
})
