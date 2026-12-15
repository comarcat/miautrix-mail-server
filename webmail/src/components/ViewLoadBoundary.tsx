import React from "react";
import { useI18n } from "../i18n/useI18n";

interface ViewLoadBoundaryProps {
  online: boolean;
  children: React.ReactNode;
  onRetry?: () => void;
}

interface ViewLoadBoundaryState {
  failed: boolean;
}

class ViewLoadBoundaryInner extends React.Component<
  ViewLoadBoundaryProps & { t: (key: "nav.viewLoadFailed" | "nav.viewLoadRetry" | "nav.viewLoadOffline") => string },
  ViewLoadBoundaryState
> {
  state: ViewLoadBoundaryState = { failed: false };

  static getDerivedStateFromError(): ViewLoadBoundaryState {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div
          role="alert"
          className="m-gutter-md flex flex-col items-start gap-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-md font-body text-body-md text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface"
        >
          <p>{this.props.t("nav.viewLoadFailed")}</p>
          {!this.props.online && <p>{this.props.t("nav.viewLoadOffline")}</p>}
          <button
            type="button"
            disabled={!this.props.online}
            className="min-h-11 rounded bg-light-primary px-gutter-md font-label text-label-md text-light-on-primary disabled:cursor-not-allowed disabled:opacity-60 dark:bg-dark-primary dark:text-dark-on-primary"
            onClick={() => this.props.onRetry ? this.props.onRetry() : window.location.reload()}
          >
            {this.props.t("nav.viewLoadRetry")}
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export const ViewLoadBoundary: React.FC<Pick<ViewLoadBoundaryProps, "online" | "children" | "onRetry">> = ({
  online,
  children,
  onRetry,
}) => {
  const { t } = useI18n();
  return <ViewLoadBoundaryInner online={online} onRetry={onRetry} t={t}>{children}</ViewLoadBoundaryInner>;
};
