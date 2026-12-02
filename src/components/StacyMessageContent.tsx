import { Component, type ErrorInfo, type ReactNode, useMemo } from "react";
import { Renderer } from "@openuidev/react-lang";
import { MessageResponse } from "@/components/ai-elements/message";
import { stacyOpenUILibrary, validateOpenUIResponse } from "@/lib/openui-library";

interface BoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface BoundaryState {
  hasError: boolean;
}

class OpenUIErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Fall back silently to readable Markdown when untrusted UI fails to render.
  }

  override render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export function StacyMessageContent({ content }: { content: string }) {
  const parsed = useMemo(() => validateOpenUIResponse(content), [content]);
  const markdownFallback = <MessageResponse>{content}</MessageResponse>;

  if (!parsed.isOpenUI || !parsed.code) {
    return markdownFallback;
  }

  return (
    <OpenUIErrorBoundary fallback={markdownFallback}>
      <Renderer
        response={parsed.code}
        library={stacyOpenUILibrary}
        isStreaming={false}
        publishObservability={false}
      />
    </OpenUIErrorBoundary>
  );
}
