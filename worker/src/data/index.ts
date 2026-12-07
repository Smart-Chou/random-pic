import rawImages from './images.json'
import overrides from './overrides.json'

export interface Image {
  id: number
  name: string
  hash: string
  url: string
  category: string
  enabled: boolean
  weight: number
  tags: string[]
}

type ImageOverride = Partial<Pick<Image, 'enabled' | 'weight' | 'tags'>>

/**
 * images.json 由 scripts/fetch-images.sh 从 R2 重新生成，不要手改；
 * 需要下线某张图、调整权重或打标签时，写进 overrides.json：
 *   { "/meitu/anime/100-94b8436c": { "enabled": false, "weight": 5, "tags": ["portrait"] } }
 */
const overrideMap = overrides as Record<string, ImageOverride>

export const images: Image[] = rawImages.map((image) => ({
  ...image,
  enabled: true,
  weight: 1,
  tags: [],
  ...(overrideMap[image.url] ?? {}),
}))
