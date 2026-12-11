import { useRef, useState } from 'react';
import { isPromptLengthValid, MAX_PROMPT_LENGTH } from '../utils/promptLength';

interface PromptInputProps {
  onGenerate: (prompt: string) => void;
  isLoading: boolean;
  history?: readonly string[];
}

const EXAMPLES = [
  { icon: 'chest', label: '인벤토리', prompt: '픽셀 RPG 인벤토리를 만들어줘. 슬롯을 선택하면 아이템 이름, 설명, 보유 수량을 보여줘.' },
  { icon: 'scroll', label: '퀘스트 일지', prompt: '픽셀 RPG 퀘스트 일지를 만들어줘. 진행 중과 완료 탭, 목표 체크리스트, 보상 정보를 넣어줘.' },
  { icon: 'shield', label: '캐릭터 상태', prompt: '픽셀 RPG 캐릭터 상태창을 만들어줘. 이름과 레벨, 체력과 마나, 장착 장비를 보여줘.' },
  { icon: 'coin', label: '상점 목록', prompt: '픽셀 RPG 상점 UI를 만들어줘. 아이템과 가격, 남은 골드를 표시하고 구매하면 골드와 수량을 갱신해줘.' },
  { icon: 'speech', label: '대화 상자', prompt: '픽셀 RPG 대화 상자를 만들어줘. 화자 이름과 대사를 표시하고 선택지에 따라 다음 대사가 달라지게 해줘.' },
  { icon: 'marker', label: '지역 지도', prompt: '픽셀 RPG 지역 지도 UI를 만들어줘. 마을, 던전, 상점 표시를 선택하면 각 장소의 정보를 보여줘.' },
];

export function PromptInput({ onGenerate, isLoading, history = [] }: PromptInputProps) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [prompt, setPrompt] = useState('');
  const isTooLong = !isPromptLengthValid(prompt);
  const trimmedPrompt = prompt.trim();
  const canGenerate = Boolean(trimmedPrompt) && !isTooLong && !isLoading;

  const fillPrompt = (text: string) => {
    setPrompt(text);
    input.current?.focus();
  };

  const handleSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (canGenerate) {
      onGenerate(trimmedPrompt);
    }
  };

  return (
    <section className="prompt-section" aria-labelledby="prompt-title">
      <h2 id="prompt-title"><label htmlFor="prompt">제작 주문서</label></h2>
      <form onSubmit={handleSubmit} className="prompt-form">
        <textarea
          ref={input}
          id="prompt"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="만들고 싶은 UI를 적어주세요. 예를 들면 아이템을 선택해 설명을 읽을 수 있는 인벤토리."
          className="prompt-textarea"
          aria-invalid={isTooLong || undefined}
          aria-describedby={isTooLong ? 'prompt-length-error' : undefined}
          rows={4}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
              handleSubmit(e);
            }
          }}
        />
        {isTooLong && (
          <p id="prompt-length-error" className="prompt-error" role="alert">
            프롬프트를 {MAX_PROMPT_LENGTH}자 이내로 줄여주세요.
          </p>
        )}
        <div className="prompt-actions">
          <span className="shortcut"><kbd>Ctrl</kbd> + <kbd>Enter</kbd></span>
          <button type="submit" className="btn-generate" disabled={!canGenerate}>
            {isLoading ? '생성 중...' : '컴포넌트 생성'}
          </button>
        </div>
      </form>
      {history.length > 0 && (
        <details className="prompt-history">
          <summary>프롬프트 히스토리</summary>
          <ul aria-label="이전 프롬프트">
            {history.map((previousPrompt) => (
              <li key={previousPrompt}>
                <button className="example-button" onClick={() => fillPrompt(previousPrompt)} type="button">
                  {previousPrompt}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="prompt-examples">
        <h3>제작 예시</h3>
        <ul>
          {EXAMPLES.map(({ icon, label, prompt: example }) => (
            <li key={label}>
              <button
                className="example-button"
                onClick={() => fillPrompt(example)}
                type="button"
              >
                <span className={`recipe-icon recipe-icon--${icon}`} aria-hidden="true" />{label}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
