/**
 * Something on the table that may fail to load (a school's picture, a car's
 * model) and must never take the table down with it: inside `<Quietly>`, a
 * failure shows `fallback` instead, and `onFail` hears it once.
 */
import * as React from "react";

export class Quietly extends React.Component<
  {
    fallback?: React.ReactNode;
    onFail?: (error: unknown) => void;
    children: React.ReactNode;
  },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    this.props.onFail?.(error);
  }
  render() {
    return this.state.failed
      ? (this.props.fallback ?? null)
      : this.props.children;
  }
}
