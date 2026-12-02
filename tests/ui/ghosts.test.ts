// @vitest-environment jsdom
// v7 design R1: one hand-made character supplies the named teaching poses.
import { describe, expect, it } from 'vitest';
import { BODY, ghostPose, ghostSprite, type GhostPose } from '../../src/ui/ghosts';

describe('Field Notes ghost character', () => {
  it('maps pipeline and cache events to the visual poses', () => {
    expect(ghostPose('decorative')).toBe('guide');
    expect(ghostPose('raw')).toBe('stall');
    expect(ghostPose('branch-data')).toBe('stall');
    expect(ghostPose('load-use')).toBe('load-use');
    expect(ghostPose('control')).toBe('flush');
    expect(ghostPose('mispredict')).toBe('flush');
    expect(ghostPose('miss')).toBe('cache-miss');
    expect(ghostPose('possessed')).toBe('possessed'); // v10: the sixth pose, for the Possessed band
  });

  it.each<GhostPose>(['guide', 'stall', 'flush', 'load-use', 'cache-miss', 'possessed'])('%s uses the shared body and stays decorative', (pose) => {
    const sprite = ghostSprite(pose);
    expect(sprite.getAttribute('data-ghost-pose')).toBe(pose);
    expect(sprite.getAttribute('aria-hidden')).toBe('true');
    expect(sprite.querySelector('.ghost-body')?.getAttribute('d')).toBe(BODY);
    expect(sprite.querySelectorAll('.ghost-eye')).toHaveLength(2);
    expect(sprite.querySelector('.ghost-mark')).not.toBeNull();
  });
});
