import { describe, expect, test } from 'vitest'
import { TaskState, type Tasks } from '@xmcl/runtime-api'
import { computeLaunchTaskAggregate, isMatchingLaunchTask } from './launchTask'

function makeTask(partial: Partial<Tasks> & Pick<Tasks, 'type'>): Tasks {
  return {
    ...partial,
    id: partial.id ?? partial.type,
    key: partial.key ?? partial.type,
    type: partial.type,
    state: partial.state ?? TaskState.Running,
    substate: partial.substate ?? {},
    progress: partial.progress,
  } as Tasks
}

describe('isMatchingLaunchTask', () => {
  const runtime = {
    minecraft: '26.3',
    fabricLoader: '0.20.1',
  }

  test('matches version, libraries, assets, and fabric tasks for the instance', () => {
    expect(
      isMatchingLaunchTask(
        makeTask({ type: 'installVersion', version: '26.3' } as any),
        'C:\\instances\\frost',
        runtime,
        undefined,
      ),
    ).toBe(true)
    expect(
      isMatchingLaunchTask(
        makeTask({ type: 'installFabric', minecraft: '26.3', loader: '0.20.1' } as any),
        'C:\\instances\\frost',
        runtime,
        undefined,
      ),
    ).toBe(true)
    expect(
      isMatchingLaunchTask(
        makeTask({ type: 'installLibraries' } as any),
        'C:\\instances\\frost',
        runtime,
        undefined,
      ),
    ).toBe(true)
    expect(
      isMatchingLaunchTask(
        makeTask({ type: 'installAssets', version: '26.3' } as any),
        'C:\\instances\\frost',
        runtime,
        undefined,
      ),
    ).toBe(true)
  })

  test('ignores mismatched versions or empty instance paths', () => {
    expect(
      isMatchingLaunchTask(
        makeTask({ type: 'installVersion', version: '1.20.1' } as any),
        'C:\\instances\\frost',
        runtime,
        undefined,
      ),
    ).toBe(false)
    expect(
      isMatchingLaunchTask(
        makeTask({ type: 'installVersion', version: '26.3' } as any),
        '',
        runtime,
        undefined,
      ),
    ).toBe(false)
  })
})

describe('computeLaunchTaskAggregate', () => {
  test('aggregates bytes, percentage, and speed across concurrent install tasks', () => {
    const versionTask = makeTask({
      id: 't-ver',
      type: 'installVersion',
      version: '26.3',
      progress: { progress: 100, total: 100, speed: 0, url: '', acceptRanges: true },
    } as any)
    const libsTask = makeTask({
      id: 't-lib',
      type: 'installLibraries',
      progress: { progress: 300, total: 500, speed: 50, url: '', acceptRanges: true },
    } as any)
    const assetsTask = makeTask({
      id: 't-ass',
      type: 'installAssets',
      version: '26.3',
      progress: { progress: 100, total: 400, speed: 150, url: '', acceptRanges: true },
    } as any)

    const agg = computeLaunchTaskAggregate([versionTask, libsTask, assetsTask])
    expect(agg.progress).toBe(500)
    expect(agg.total).toBe(1000)
    expect(agg.percent).toBe(50)
    expect(agg.indeterminate).toBe(false)
    expect(agg.speed).toBe(200)
    // Prefers actively transferring sub-task over finished wrapper
    expect(agg.activeTask?.id).toBe('t-lib')
  })

  test('marks aggregate indeterminate when running tasks have not reported total size yet', () => {
    const versionTask = makeTask({
      id: 't-ver',
      type: 'installVersion',
      version: '26.3',
      progress: 0 as any,
    } as any)

    const agg = computeLaunchTaskAggregate([versionTask])
    expect(agg.indeterminate).toBe(true)
    expect(agg.percent).toBeUndefined()
    expect(agg.total).toBe(-1)
    expect(agg.activeTask?.id).toBe('t-ver')
  })
})
