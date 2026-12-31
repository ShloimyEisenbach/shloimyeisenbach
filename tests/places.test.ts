import { describe, expect, it } from 'vitest'
import { addressLine, directions, findMapLink } from '../src/lib/places'

describe('directions links', () => {
  it('makes both links from the address', () => {
    const d = directions({ address: 'Ateres Hall\n123 Main St,\nLakewood, NJ' })
    expect(d.waze).toBe('https://waze.com/ul?q=Ateres%20Hall%2C%20123%20Main%20St%2C%20Lakewood%2C%20NJ&navigate=yes')
    expect(d.google).toBe('https://www.google.com/maps/search/?api=1&query=Ateres%20Hall%2C%20123%20Main%20St%2C%20Lakewood%2C%20NJ')
    expect(directions({ address: 'רחוב הרצל 5' }).waze).toContain(encodeURIComponent('רחוב הרצל 5'))
  })
  it('has no links without a place', () => {
    expect(directions({})).toEqual({ waze: null, google: null })
    expect(directions({ address: ' \n ' })).toEqual({ waze: null, google: null })
    expect(addressLine(undefined)).toBe('')
  })
  it('uses pasted links, also from a shared sentence', () => {
    expect(findMapLink('waze', 'Use Waze to drive to Ateres Hall: https://waze.com/ul/hdr5x7abc')).toBe('https://waze.com/ul/hdr5x7abc')
    expect(findMapLink('waze', 'www.waze.com/live-map/directions?to=ll.40.1%2C-74.2')).toBe('https://www.waze.com/live-map/directions?to=ll.40.1%2C-74.2')
    for (const g of ['https://maps.app.goo.gl/AbC123', 'https://goo.gl/maps/xyz', 'https://www.google.com/maps/place/Hall/@40.1,-74.2,17z', 'https://maps.google.com/?q=40.1,-74.2', 'https://www.google.co.il/maps/place/X']) expect(findMapLink('google', g), g).toBe(g)
    expect(findMapLink('google', 'https://maps.google.com?q=40.1,-74.2')).toBe('https://maps.google.com/?q=40.1,-74.2')
    expect(directions({ address: 'Hall', maps: 'https://maps.app.goo.gl/AbC123' })).toEqual({ waze: 'https://waze.com/ul?q=Hall&navigate=yes', google: 'https://maps.app.goo.gl/AbC123' })
  })
  it('never sends guests anywhere else', () => {
    for (const x of ['https://evil.example/waze.com/ul', 'https://waze.com.evil.example/ul', 'https://waze.com@evil.example/ul', 'javascript:alert(1)//waze.com/', 'https://notwaze.com/ul', 5, null]) expect(findMapLink('waze', x), String(x)).toBeNull()
    for (const x of ['https://evil.example?https://maps.google.com', 'https://www.google.com/url?q=https://evil.example', 'https://google.evil.example/maps', 'https://goo.gl/abc', 'https://sites.google.com/maps/x', 'https://maps.app.goo.gl.evil.example/x']) expect(findMapLink('google', x), x).toBeNull()
  })
})
