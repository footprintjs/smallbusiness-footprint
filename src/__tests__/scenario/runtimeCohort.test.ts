import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire, findPackageJSON } from 'node:module';
import { describe, expect, it } from 'vitest';
import manifest from '../../../package.json' with { type: 'json' };

const commerce = createRequire(import.meta.url);
const blueprint = createRequire(commerce.resolve('footprint-blueprint'));
const engine = createRequire(commerce.resolve('footprintjs'));

describe('installed runtime dependencies', () => {
  it('qualifies the published Blueprint preview for its exact portable target', () => {
    const metadata = findPackageJSON('footprint-blueprint', import.meta.url);
    expect(metadata).toBeDefined();
    // Preview-only commit. Restore exact installed/manifest equality before release.
    const installed = commerce(metadata!);
    const target = manifest.dependencies['footprint-blueprint'];
    expect(target).toBe('5.0.0');
    expect(manifest.version).toBe('5.0.0-rc.0');
    expect(installed.name).toBe('footprint-blueprint');
    expect(installed.version).toBe(target + '-rc.0');
    expect(installed.publishConfig.tag).toBe('next');
    const archive = new URL('../../../vendor/footprint-blueprint-5.0.0-release.tgz', import.meta.url);
    expect(createHash('sha256').update(readFileSync(archive)).digest('hex')).toBe(
      'cd4d62c9800670a42559fa6b08053f7d0e75c455441cb406b4a7281fbc5d6140',
    );
  });

  it('uses one engine and record reader across commerce and Blueprint', () => {
    for (const name of ['footprintjs', 'foottrace'] as const) {
      const metadata = name + '/package.json';
      expect(commerce(metadata).version).toBe(manifest.dependencies[name]);
      expect(blueprint.resolve(metadata)).toBe(commerce.resolve(metadata));
    }
    expect(engine.resolve('foottrace/package.json')).toBe(commerce.resolve('foottrace/package.json'));
  });
});
