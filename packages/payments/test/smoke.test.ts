import { describe, expect, it } from 'vitest';
import { PACKAGE_NAME } from '@taroth/payments';

describe('@taroth/payments', () => {
  it('экспортируется и резолвится из workspace', () => {
    expect(PACKAGE_NAME).toBe('@taroth/payments');
  });
});
