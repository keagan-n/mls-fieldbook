// Page numbers, spread boundaries and question positions apply to these layouts only.
// Match locally before displaying a crop or linking a reader to a specific figure.
const editions = {
  b9bfc33887d48005018ffeac063078a65933be610b828a927e0a1333de8e2e31: 'boc',
  '129aee8cd0472eb2d9435202dd9e59c9f4f8f36ee0328df3497320f39d58f3be': 'harr',
  a14ceb122a71c6dbc4af7538360dc426b7031b047f21aca3f39a01fbb0eb5b37: 'rodak',
  '358d259f885da6be14109b193b12cc752f34b2ea6b22541cadba84255f103ffc': 'bottomLine',
  '5c028e191f74c683474d7b2396b54df70957df6e4a02cf8c047b3220d8012396': 'bailey',
} as const
type Edition = (typeof editions)[keyof typeof editions]
export async function identify(data: ArrayBuffer): Promise<Edition | undefined> {
  if (!crypto.subtle) return undefined
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  const hash = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return editions[hash as keyof typeof editions]
}
