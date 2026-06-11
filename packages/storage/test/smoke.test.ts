import { describe, expect, it } from 'vitest';
import { PACKAGE_NAME } from '@taroth/storage';

describe('@taroth/storage', () => {
  it('экспортируется и резолвится из workspace', () => {
    expect(PACKAGE_NAME).toBe('@taroth/storage');
  });
});
