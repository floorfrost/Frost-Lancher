import { computed } from 'vue'
import useSWRV from 'swrv'
import type { LauncherNews } from './launcherNews'
import { useSWRVConfig } from './swrvConfig'

export interface PlayPageImage {
  title: string
  url: string
}

export interface NewsPageImage {
  title: string
  url: string
  dimensions: {
    width: number
    height: number
  }

}
export interface NewsItem {
  title: string
  tag: string
  category: string
  date: string
  text: string
  playPageImage: PlayPageImage
  newsPageImage: NewsPageImage
  readMoreLink: string
  cardBorder: boolean
  newsType: string[]
  id: string
}
const XMCL_NEWS_PATTERN = /\bxmcl\b|api\.xmcl\.app|xmcl\.app\//i

export function isOfficialMinecraftNewsItem(item: Pick<LauncherNews, 'title' | 'description' | 'link'>): boolean {
  return !XMCL_NEWS_PATTERN.test(`${item.title} ${item.description} ${item.link}`)
}

export function mapMojangNewsToCarouselItems(entries: NewsItem[]): LauncherNews[] {
  return entries
    .map((n) => ({
      title: n.title,
      category: n.tag || n.category || 'Minecraft',
      date: n.date,
      description: n.text,
      image: {
        url: n.newsPageImage.url,
        width: n.newsPageImage.dimensions.width,
        height: n.newsPageImage.dimensions.height,
      },
      link: n.readMoreLink,
    }))
    .filter(isOfficialMinecraftNewsItem)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
}

export function useMojangNews() {
  const { data, error, isValidating, mutate } = useSWRV('/news', async () => {
    const resp = await fetch('https://launchercontent.mojang.com/v2/news.json')
    const result: { version: number; entries: NewsItem[] } = await resp.json()
    if (result.version === 1) {
      const entries = result.entries.filter(e => e.category === 'Minecraft: Java Edition')
      for (const e of entries) {
        e.newsPageImage.url = new URL(e.newsPageImage.url, 'https://launchercontent.mojang.com').toString()
        e.playPageImage.url = new URL(e.playPageImage.url, 'https://launchercontent.mojang.com').toString()
      }
      return entries
    } else {
    // error
      return []
    }
  }, useSWRVConfig())
  const news = computed(() => data.value || [] as NewsItem[])
  return {
    news,
    isValidating,
    mutate,
    error,
  }
}
