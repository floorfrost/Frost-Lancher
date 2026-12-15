import { describe, expect, it } from 'vitest'
import {
  isOfficialMinecraftNewsItem,
  mapMojangNewsToCarouselItems,
  type NewsItem,
} from './mojangNews'

function makeMojangItem(overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id: overrides.id ?? 'id-1',
    title: overrides.title ?? "New on Java Realms: Frankenstein's Map",
    tag: overrides.tag ?? 'News',
    category: overrides.category ?? 'Minecraft: Java Edition',
    date: overrides.date ?? '2026-11-27',
    text: overrides.text ?? 'Explore new Java Realms maps.',
    playPageImage: overrides.playPageImage ?? {
      title: 'Play',
      url: 'https://launchercontent.mojang.com/img/play.jpg',
    },
    newsPageImage: overrides.newsPageImage ?? {
      title: 'News',
      url: 'https://launchercontent.mojang.com/img/news.jpg',
      dimensions: { width: 1200, height: 675 },
    },
    readMoreLink: overrides.readMoreLink ?? 'https://www.minecraft.net/article/java-realms',
    cardBorder: false,
    newsType: ['News page'],
  }
}

describe('mojangNews helpers', () => {
  it('maps Mojang Java news items cleanly, sorts newest-first, and excludes any XMCL entries', () => {
    const mapped = mapMojangNewsToCarouselItems([
      makeMojangItem({ id: 'old', title: 'Halloween on Realms', date: '2026-10-30', tag: '' }),
      makeMojangItem({
        id: 'xmcl',
        title: 'XMCL v0.77.0 Release',
        readMoreLink: 'https://xmcl.app/en/blog/posts/v0-77-0-release',
        date: '2026-12-01',
      }),
      makeMojangItem({ id: 'new', title: 'Java Snapshot Notes', date: '2026-11-27', tag: 'Snapshot' }),
    ])

    expect(mapped.map((item) => item.title)).toEqual([
      'Java Snapshot Notes',
      'Halloween on Realms',
    ])
    expect(mapped[1].category).toBe('Minecraft: Java Edition')
  })

  it('rejects XMCL links and titles while keeping Minecraft announcements', () => {
    expect(isOfficialMinecraftNewsItem({
      title: 'Major XMCL Website Update',
      description: 'Documentation hub update',
      link: 'https://xmcl.app/en/blog/posts/site-redesign',
    })).toBe(false)

    expect(isOfficialMinecraftNewsItem({
      title: 'New on Java Realms',
      description: 'Official Minecraft Java Edition maps',
      link: 'https://www.minecraft.net/en-us/article/new-java-realms',
    })).toBe(true)
  })
})
