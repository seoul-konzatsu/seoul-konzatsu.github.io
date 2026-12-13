import { render } from 'preact';
import '@fontsource/noto-sans-jp/400.css';
import '@fontsource/noto-sans-jp/500.css';
import '@fontsource/noto-sans-jp/700.css';
import './styles.css';
import { App } from './app.tsx';
import { registerServiceWorker } from './lib/sw.ts';

registerServiceWorker();

render(<App />, document.getElementById('app')!);
