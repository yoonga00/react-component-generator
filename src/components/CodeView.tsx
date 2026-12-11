import { useState } from 'react';

interface CodeViewProps {
  code: string;
  isStreaming: boolean;
}

export function CodeView({ code, isStreaming }: CodeViewProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="code-panel">
      <div className="panel-header">
        {isStreaming ? (
          <span role="status">코드를 받고 있어요.</span>
        ) : (
          <button className="btn-copy" onClick={handleCopy}>
            {copied ? '코드 복사됨' : '코드 복사'}
          </button>
        )}
      </div>
      <pre className="code-block" tabIndex={0} aria-label="React 코드">
        <code>{code}</code>
      </pre>
    </div>
  );
}
