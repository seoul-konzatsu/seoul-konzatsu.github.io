import { Component, type ComponentChildren } from 'preact';
import { t } from '../i18n/index.ts';

/** 画面の読み込みに失敗した時に、真っ白にせず「読み直す」ボタンを出す */
export class ErrorBoundary extends Component<{ children: ComponentChildren }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.warn('画面の読み込みに失敗しました', e);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div class="status" role="alert">
        <p>{t('app.viewFailed')}</p>
        <button class="btn btn-primary" type="button" onClick={() => location.reload()}>
          {t('app.reload')}
        </button>
      </div>
    );
  }
}
