# API 서버 규칙

## Module Context

요청을 선택된 제공업체로 전달하고, 생성 응답을 클라이언트가 실행할 코드로 정리한다.

## Tech Stack & Constraints

- 이 영역의 HTTP 진입점은 Bun의 `Bun.serve`이며, 제공업체 호출은 `fetch`를 사용한다. 제공업체별 요청 형식과 응답 파싱은 API 경로별 함수에 둔다. [Anthropic 요청](./index.ts#L68-L96), [Google 요청](./index.ts#L98-L132), [Bun 리스너](./index.ts#L138-L140)

## Implementation Patterns

- 제공업체 응답은 공통 경로에서 코드 펜스를 먼저 제거한 뒤 `render` 호출을 보정한다. 두 처리를 제공업체별 분기로 옮기지 않는다. [공통 반환 경로](./index.ts#L183-L190), [문자열 보정](./generator.ts#L4-L24)
- 직접 입력한 키가 있으면 같은 제공업체의 환경변수보다 우선한다. 키 누락과 프롬프트 누락에 대한 서버의 400 응답을 유지한다. [키 우선순위](./index.ts#L59-L66), [요청 검증](./index.ts#L167-L181)

## Testing Strategy

- `bun run test server`를 실행한다. `generator`와 `fallback`은 서버를 시작하지 않고 직접 import한다. 모델 재시도는 주입된 `attempt`와 `vi.fn`으로 검증한다. [보정 테스트](./generator.test.ts#L1-L7), [폴백 테스트](./fallback.test.ts#L1-L25)

## Local Golden Rules

- **Google 경로의 폴백**. 모델을 선언 순서대로 시도하고 첫 성공에서 종료한다. 전부 실패하면 마지막 오류를 상위로 보낸다. Google의 `MAX_TOKENS` 응답도 실패로 처리해 잘린 코드를 성공으로 반환하지 않는다. [모델 순서](./index.ts#L4-L5), [잘림 판정과 폴백](./index.ts#L122-L136), [시도 순서와 오류 전달](./fallback.ts#L3-L20)
- **출력 보정**. 생성 프롬프트가 이미 `render(...)`를 요구해도 응답 보정은 유지한다. 기존 호출을 중복 추가하지 않으며, 대상 선언을 찾지 못하면 보정 함수는 입력을 그대로 반환한다. [시스템 프롬프트](./index.ts#L9-L20), [보정 조건](./generator.ts#L12-L24), [회귀 테스트](./generator.test.ts#L20-L40)
