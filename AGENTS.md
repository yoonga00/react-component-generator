# 프로젝트 에이전트 규칙

## Operational Commands

- 개발 서버와 Vite를 함께 실행하려면 `bun run dev`를 사용한다. API만 확인할 때는 `bun run server`를 사용한다. [스크립트](./package.json#L6-L13)
- 검증은 `bun run lint`, `bun run test`, `bun run build`로 실행한다. 테스트는 Vite 설정의 jsdom과 공통 초기화를 적용하는 Vitest 스크립트를 사용한다. [테스트 설정](./vite.config.ts#L16-L21)
- 의존성 변경에는 Bun을 사용하고 `bun.lock`을 함께 갱신한다. 새 체크아웃에서 잠금 파일을 유지해 설치하려면 `bun install --frozen-lockfile`을 사용한다. [실행 환경](./package.json#L6-L13), [잠금 파일](./bun.lock)

## Golden Rules

- **API 키 경계**. 서버 키의 원문은 서버에서만 사용한다. `GET /api/config`에는 제공업체별 보유 여부를 불리언으로 반환하고, 키나 키가 포함된 URL을 클라이언트 응답 또는 로그에 추가하지 않는다. 실제 키를 커밋하지 않는다. [환경변수와 키 선택](./server/index.ts#L59-L66), [Google 요청](./server/index.ts#L98-L103), [설정 응답](./server/index.ts#L147-L156), [Git 제외 규칙](./.gitignore#L32)
- **프록시와 포트**. UI는 상대 경로 `/api`를 사용한다. API 포트를 바꿀 때는 Vite 프록시 대상과 Bun 리스너를 함께 바꾼다. [클라이언트 요청](./src/hooks/useComponentGenerator.ts#L22-L27), [프록시](./vite.config.ts#L8-L15), [Bun 리스너](./server/index.ts#L138-L140)
- **제공업체 기본값**. UI는 Google을 선택해 요청에 명시하고, 서버는 제공업체 필드가 생략되면 Anthropic을 선택한다. 기본값 변경은 두 진입점의 영향과 양쪽 제공업체 타입을 함께 검토한다. [UI 기본값](./src/App.tsx#L18), [요청 본문](./src/hooks/useComponentGenerator.ts#L22-L27), [서버 기본값](./server/index.ts#L159-L165), [타입](./src/types/index.ts#L1)
- **생성 결과 계약**. 생성 코드는 외부 import 없이 실행되는 JavaScript와 JSX이며, `noInline` 미리보기에 필요한 `render(...)` 호출을 포함한다. 계약을 변경할 때는 시스템 프롬프트, 서버 보정, 미리보기를 함께 검토한다. [생성 계약](./server/index.ts#L7-L20), [서버 보정](./server/index.ts#L183-L190), [미리보기 실행](./src/components/LivePreview.tsx#L9-L15)
- **테스트 경계**. 문자열 보정과 모델 폴백은 외부 API 없이 단위 테스트하고, 프롬프트 UI는 사용자의 조작과 콜백으로 검증한다. 두 계층의 계약을 바꿀 때는 서버 및 UI 검증을 각각 수행한다. [응답 보정 테스트](./server/generator.test.ts#L4-L40), [폴백 테스트](./server/fallback.test.ts#L4-L42), [입력 테스트](./src/components/PromptInput.test.tsx#L6-L29)

## TDD Rule

> **이 규칙은 Rigid — 상황에 맞게 변형하지 마라**

이 섹션은 **전역 기본값(fallback)**이다. 해당 경로의 하위 `AGENTS.md`에 별도 TDD 규칙이 있으면 **하위 규칙을 우선 적용한다**.

### 적용 기준

- **필수** — 비즈니스 로직, API, 유틸리티 함수, 버그 수정.
- **불필요** — 타입 정의, 설정 파일, 순수 UI(스타일·레이아웃·정적 문구만 변경), SQL.

### RED–GREEN–REFACTOR

1. **RED** — **동작 하나당 테스트 하나**를 먼저 작성한다. 반드시 테스트를 실행해 실패를 확인한다. 실패 원인은 **목표 동작의 미구현**이어야 한다. 버그 수정에서는 기존 버그가 재현되어야 한다. 문법 오류나 테스트 환경 문제로 실패하면 이를 먼저 해결하고 다시 실행한다.
2. **GREEN** — 현재 테스트를 통과시키는 **최소한의 프로덕션 코드**만 작성한다. **YAGNI**에 따라 미리 필요한 기능을 추측해 구현하지 않는다. 신규 테스트와 기존 테스트가 **모두 통과**하는지 확인한다.
3. **REFACTOR** — 중복을 제거하고, 이름을 개선하고, 필요하면 헬퍼를 추출한다. 테스트를 다시 실행해 **GREEN을 유지**하고, **새 동작은 추가하지 않는다**.
4. **반복** — 다음 동작의 **RED**로 돌아간다.

### 선작성 코드 삭제

TDD 필수 작업에서 테스트보다 프로덕션 코드를 먼저 작성했다면 **이번 작업에서 선작성한 코드를 삭제하고 RED부터 다시 시작한다**. 해당 코드를 **참고용으로 남기는 것도 금지**한다.

### 변명 차단표

| 변명 | 적용할 규칙 |
| --- | --- |
| 너무 단순해서 테스트 불필요 | 적용 대상이면 단순한 동작도 테스트 하나로 먼저 명시한다. |
| 나중에 추가하겠다 | 구현 전에 실패를 확인해야 테스트가 미구현 동작을 잡는지 알 수 있다. |
| 시간이 없다 | 작업을 한 동작으로 줄이고 그 동작의 RED부터 시작한다. |
| 삭제하면 낭비 | 선작성 코드를 삭제하고 RED부터 다시 시작한다. |
| 프로토타입이다 | 프로토타입에도 동일한 적용 기준을 사용한다. |

## Project Context

사용자가 UI 제작 요청을 빠르게 반복하면서 실행 결과와 재사용할 코드를 함께 확인할 수 있게 한다.

- React 19, TypeScript, Vite, Bun, Vitest

## Standards & References

- 사용자용 설치와 기능 설명은 [README](./README.md)를 참조한다. 타입 전용 import 및 엄격한 타입 검사는 [TypeScript 설정](./tsconfig.app.json#L13-L23)을 따른다.
- 커밋은 독립적으로 검토할 수 있는 목적 단위로 묶고, 제목에 `타입: 한국어 요약`을 사용한다. [커밋 스킬](./.agents/skills/commit/SKILL.md#L6-L11)
- 규칙, 명령 또는 근거 링크가 코드와 달라지면 해당 문서의 갱신을 제안한다.

## Context Map

- **[API 제공업체, 응답 보정, 모델 폴백 수정](./server/AGENTS.md)** — Bun 핸들러와 순수 함수 테스트를 다룰 때 적용한다.
- **[제작 주문서, 설정, 미리보기 수정](./src/AGENTS.md)** — 브라우저 UI와 생성 요청 흐름을 다룰 때 적용한다.
