import { ErrorBoundary as SolidErrorBoundary, type JSX } from "solid-js";
import {
  useErrorFallbackState,
  type ErrorFallbackProps,
} from "./error-boundary/errorBoundaryHelpers";
import { InlineErrorView, PanelErrorView } from "./error-boundary/ErrorFallbackViews";

export interface ErrorBoundaryProps {
  name?: string;
  route?: string;
  resetKey?: any;
  variant?: "page" | "panel" | "inline" | "silent";
  onReset?: () => void;
  children?: JSX.Element;
}

function ErrorFallback(props: ErrorFallbackProps): JSX.Element {
  const state = useErrorFallbackState(props);
  if (props.variant === "silent") return null;
  if (props.variant === "inline") {
    return (
      <InlineErrorView
        name={props.name}
        errMsg={state.errMsg()}
        onRetry={state.handleRetry}
      />
    );
  }
  return <PanelErrorView fallbackProps={props} state={state} />;
}

export function ErrorBoundary(props: ErrorBoundaryProps): JSX.Element {
  return (
    <SolidErrorBoundary
      fallback={(err, reset) => (
        <ErrorFallback
          err={err}
          reset={reset}
          resetKey={props.resetKey}
          name={props.name || "Component"}
          route={props.route || ""}
          variant={props.variant || "panel"}
          onReset={props.onReset}
        />
      )}
    >
      {props.children}
    </SolidErrorBoundary>
  );
}

export default ErrorBoundary;
