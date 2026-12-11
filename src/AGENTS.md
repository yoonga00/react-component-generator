# 브라우저 UI 규칙

## Module Context

주문서와 제공업체 설정을 생성 요청에 연결하고, 응답을 미리보기와 복사 가능한 코드로 표시한다.

## Tech Stack & Constraints

- React 19와 `react-live` 4를 사용한다. 생성 코드의 실행과 오류 표시를 같은 `LiveProvider`에 둔다. [의존성](../package.json#L15-L19), [미리보기 구성](./components/LivePreview.tsx#L7-L16)

## Implementation Patterns

- `useComponentGenerator`에서 요청 상태와 결과 목록을 갱신한다. 성공한 결과는 생성 시각을 `Date`로 저장하고 최신 결과부터 표시한다. [요청과 상태 갱신](./hooks/useComponentGenerator.ts#L13-L48), [카드의 시간 표시](./components/ComponentCard.tsx#L15-L21)
- 제작 예시는 전체 프롬프트를 주문서에 채우고 입력란으로 포커스를 돌려준다. 예시 아이콘을 추가하면 `recipe-icon--<icon>`에 대응하는 스타일을 함께 정의한다. [예시 선택](./components/PromptInput.tsx#L53-L67), [아이콘 스타일](./App.css#L205-L261)

## Testing Strategy

- `bun run test src/components/PromptInput.test.tsx`로 주문서를 검증한다. 접근 가능한 역할과 이름으로 요소를 찾고, `userEvent`로 입력과 클릭을 재현한다. [입력 테스트](./components/PromptInput.test.tsx#L6-L29), [공통 초기화](./test/setup.ts#L1-L8)
- 테스트 설정에서 CSS를 비활성화하므로 레이아웃과 화면 표현을 바꾼 경우 브라우저에서 확인한다. [Vitest 설정](../vite.config.ts#L16-L21)

## Local Golden Rules

- **주문서 제출 경로**. 버튼과 Ctrl 또는 Cmd+Enter는 같은 제출 핸들러를 사용한다. 공백 입력과 생성 중에는 핸들러에서도 제출을 막고, 한글 입력기 조합 중인 Enter는 단축키로 처리하지 않는다. [공통 핸들러](./components/PromptInput.tsx#L21-L25), [키보드와 버튼 조건](./components/PromptInput.tsx#L40-L49)
- **제공업체 전환**. 제공업체를 바꿀 때 직접 입력한 키, 키 오류, 키 표시 상태를 초기화한다. 제출할 때는 현재 제공업체의 설정 여부를 사용하고, 필요한 키가 없으면 키 입력란으로 포커스를 보낸다. [키 확인과 전환](./App.tsx#L33-L50)
- **새로고침과 재생성**. 미리보기 새로고침은 `key`를 바꿔 기존 코드를 다시 마운트한다. 모델에 다시 요청하는 동작은 재생성 버튼에 둔다. [두 버튼의 동작](./components/ComponentCard.tsx#L30-L44), [미리보기 key](./components/ComponentCard.tsx#L70-L75)
