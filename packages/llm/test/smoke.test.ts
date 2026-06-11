import { describe, expect, it } from 'vitest';
import { PACKAGE_NAME } from '@taroth/llm';

describe('@taroth/llm', () => {
  it('экспортируется и резолвится из workspace', () => {
    expect(PACKAGE_NAME).toBe('@taroth/llm');
  });
});
