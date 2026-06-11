import { describe, expect, it } from 'vitest';
import { PACKAGE_NAME } from '@taroth/render';

describe('@taroth/render', () => {
  it('экспортируется и резолвится из workspace', () => {
    expect(PACKAGE_NAME).toBe('@taroth/render');
  });
});
