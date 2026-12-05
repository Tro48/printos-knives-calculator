import { Component, type ComponentChildren } from 'preact';
import { Button } from './Button';

export class ErrorBoundary extends Component<{ children: ComponentChildren }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section class="panel boundary" lang="ru" aria-label="PrintOS Помощник">
        <p role="alert">Не удалось открыть панель помощника.</p>
        <Button onClick={() => this.setState({ failed: false })}>Перезагрузить панель</Button>
      </section>
    );
  }
}
