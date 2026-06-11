import { describe, expect, it } from 'vitest';
import { PACKAGE_NAME } from '@taroth/matrix';

describe('@taroth/matrix', () => {
  it('экспортируется и резолвится из workspace', () => {
    expect(PACKAGE_NAME).toBe('@taroth/matrix');
  });
});
