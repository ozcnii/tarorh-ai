import { describe, expect, it } from 'vitest';
import { PACKAGE_NAME } from '@taroth/db';

describe('@taroth/db', () => {
  it('экспортируется и резолвится из workspace', () => {
    expect(PACKAGE_NAME).toBe('@taroth/db');
  });
});
