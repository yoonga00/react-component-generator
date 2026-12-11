import { useEffect, useRef, useState } from 'react';
import { PromptInput } from './components/PromptInput';
import { ComponentCard } from './components/ComponentCard';
import { useComponentGenerator } from './hooks/useComponentGenerator';
import { useLocalStorage } from './hooks/useLocalStorage';
import type { Provider } from './types';
import { DEFAULT_SETTINGS, restorePromptHistory, restoreSettings } from './utils/workspaceStorage';
import './App.css';

const PROVIDER_CONFIG = {
  anthropic: { label: 'Anthropic', placeholder: 'sk-ant-...' },
  google: { label: 'Google', placeholder: 'AIza...' },
} as const;

function App() {
  const keyInput = useRef<HTMLInputElement>(null);
  const [{ provider, apiKeys }, setSettings] = useLocalStorage('settings', DEFAULT_SETTINGS, restoreSettings);
  const [promptHistory, setPromptHistory] = useLocalStorage('prompt-history', [], restorePromptHistory);
  const [showKey, setShowKey] = useState(false);
  const [keyError, setKeyError] = useState(false);
  const [envKeys, setEnvKeys] = useState<Record<Provider, boolean>>({
    anthropic: false,
    google: false,
  });
  const { components, isLoading, error, generate, removeComponent, clearAll } =
    useComponentGenerator();

  useEffect(() => {
    fetch('/api/config')
      .then((res) => res.json())
      .then((data) => setEnvKeys(data.envKeys))
      .catch(() => {});
  }, []);

  const apiKey = apiKeys[provider];
  const hasEnvKey = envKeys[provider];
  const handleGenerate = (prompt: string) => {
    const key = apiKey.trim();
    if (!key && !hasEnvKey) {
      setKeyError(true);
      keyInput.current?.focus();
      return;
    }
    setKeyError(false);
    setPromptHistory((history) => [prompt, ...history.filter((entry) => entry !== prompt)]);
    generate(prompt, key || undefined, provider);
  };

  const handleProviderChange = (newProvider: Provider) => {
    setSettings((settings) => ({ ...settings, provider: newProvider }));
    setKeyError(false);
    setShowKey(false);
  };

  return (
    <div className="app">
      <header className="app-header">
        <span className="brand-mark" aria-hidden="true"><span /></span>
        <div>
          <h1>컴포넌트 공방</h1>
          <p>React 컴포넌트 생성기</p>
        </div>
      </header>

      <main className="workspace">
        <div className="composer-panel">
          <PromptInput onGenerate={handleGenerate} isLoading={isLoading} history={promptHistory} />

          <section className="settings-panel" aria-labelledby="settings-title">
            <h2 id="settings-title">실행 설정</h2>
            <div className="provider-select">
              <label htmlFor="provider">제공업체</label>
              <select
                id="provider"
                value={provider}
                onChange={(e) => handleProviderChange(e.target.value as Provider)}
              >
                {Object.entries(PROVIDER_CONFIG).map(([key, { label }]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </div>
            <div className="api-key-input">
              <label htmlFor="api-key">API 키</label>
              <div className="api-key-field">
                <input
                  ref={keyInput}
                  id="api-key"
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => {
                    const value = e.target.value;
                    setSettings((settings) => ({
                      ...settings,
                      apiKeys: { ...settings.apiKeys, [provider]: value },
                    }));
                    setKeyError(false);
                  }}
                  aria-describedby="key-status"
                  aria-invalid={keyError || undefined}
                  spellCheck={false}
                  autoCapitalize="none"
                  placeholder={hasEnvKey ? '서버에 설정된 키 사용' : PROVIDER_CONFIG[provider].placeholder}
                />
                <button
                  className="btn-toggle-key"
                  onClick={() => setShowKey((visible) => !visible)}
                  type="button"
                >
                  {showKey ? '숨기기' : '보기'}
                </button>
              </div>
              <p id="key-status" className="key-status" role={keyError ? 'alert' : undefined}>
                {keyError
                  ? `${PROVIDER_CONFIG[provider].label} API 키를 입력한 뒤 다시 생성하세요.`
                  : hasEnvKey ? '다른 키를 쓰려면 직접 입력하세요.' : '키를 입력하거나 .env에 설정하세요.'}
              </p>
            </div>
          </section>
        </div>

        <section className="results-section" aria-labelledby="results-title">
          <div className="results-header">
            <h2 id="results-title">{components.length ? '제작 결과' : '미리보기'}</h2>
            {components.length > 0 && (
              <button type="button" className="btn-clear" onClick={clearAll}>전체 삭제</button>
            )}
          </div>

          {error && <p className="error-banner" role="alert">{error}</p>}

          {components.length === 0 && (
            <div className="empty-state">
              <div className="workshop-scene" aria-hidden="true" />
              <div className="empty-copy" role="status">
                <span className="dialogue-mark" aria-hidden="true" />
                <div>
                  <h3>{isLoading ? '컴포넌트를 제작하고 있어요' : '무엇을 만들어 볼까요?'}</h3>
                  <p>{isLoading ? '완성된 컴포넌트는 이곳에서 바로 열어볼 수 있어요.' : '주문서를 채우거나 제작 예시를 골라 시작하세요.'}</p>
                </div>
              </div>
            </div>
          )}

          {isLoading && components.length > 0 && (
            <p className="loading-message" role="status">새 컴포넌트를 제작하고 있어요.</p>
          )}

          {components.map((component) => (
            <ComponentCard
              key={component.id}
              component={component}
              onRemove={removeComponent}
              onRegenerate={handleGenerate}
              isLoading={isLoading}
            />
          ))}
        </section>
      </main>
    </div>
  );
}

export default App;
