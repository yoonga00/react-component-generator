import { describe, expect, it } from 'vitest';
import { isPromptLengthValid } from './promptLength';

describe('isPromptLengthValid', () => {
  it('여러 코드 포인트로 이루어진 이모지도 화면에 보이는 글자 단위로 센다', () => {
    expect(isPromptLengthValid('👩‍💻'.repeat(500))).toBe(true);
  });

  it('입력한 공백도 500자 제한에 포함한다', () => {
    expect(isPromptLengthValid('가'.repeat(500) + ' ')).toBe(false);
  });
});
