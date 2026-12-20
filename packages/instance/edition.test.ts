import { describe, expect, it } from 'vitest'
import { DEFAULT_INSTANCE_EDITION, InstanceDataSchema, isBedrockInstance, isHorizonInstance } from './instance'

describe('instance edition', () => {
  it('should default to java when edition is absent', () => {
    const parsed = InstanceDataSchema.parse({ name: 'test' })
    expect(parsed.edition).toEqual(DEFAULT_INSTANCE_EDITION)
    expect(parsed.edition).toEqual('java')
  })

  it('should keep a valid bedrock edition', () => {
    const parsed = InstanceDataSchema.parse({ name: 'test', edition: 'bedrock' })
    expect(parsed.edition).toEqual('bedrock')
  })

  it('should keep a valid horizon edition and runtime tag', () => {
    const parsed = InstanceDataSchema.parse({
      name: 'horizon-test',
      edition: 'horizon',
      runtime: { minecraft: '26.4.1', horizon: 'nightly' },
    })
    expect(parsed.edition).toEqual('horizon')
    expect(parsed.runtime.horizon).toEqual('nightly')
    expect(isHorizonInstance(parsed)).toBe(true)
  })

  it('should fall back to java for an invalid edition value', () => {
    const parsed = InstanceDataSchema.parse({ name: 'test', edition: 'nope' as any })
    expect(parsed.edition).toEqual('java')
  })

  it('isBedrockInstance should detect bedrock instances', () => {
    expect(isBedrockInstance({ edition: 'bedrock' })).toBe(true)
    expect(isBedrockInstance({ edition: 'java' })).toBe(false)
    // Legacy instances created before the edition field existed.
    expect(isBedrockInstance({})).toBe(false)
  })

  it('isHorizonInstance should detect horizon instances by edition or runtime', () => {
    expect(isHorizonInstance({ edition: 'horizon' })).toBe(true)
    expect(isHorizonInstance({ edition: 'java', runtime: { horizon: 'nightly' } })).toBe(true)
    expect(isHorizonInstance({ edition: 'java' })).toBe(false)
    expect(isHorizonInstance({})).toBe(false)
  })
})
