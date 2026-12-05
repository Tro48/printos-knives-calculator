import { render } from 'preact';
import { GeneralSettings } from '../../features/settings/GeneralSettings';
import { KnivesTableEditor } from '../../features/settings/KnivesTableEditor';
import { ErrorBoundary } from '../../shared/ui/ErrorBoundary';
import '../../shared/styles/theme.css';
import './options.css';

function OptionsPage() {
  return <>
    <header class="options-header">
      <div class="options-wrap">
        <div class="options-brand"><span class="brand-mark" aria-hidden="true" />PrintOS Помощник</div>
        <nav aria-label="Разделы настроек">
          <a href="#general">Общие настройки</a>
          <a href="#knives">Справочник ножей</a>
        </nav>
      </div>
    </header>
    <main class="options-wrap options-main">
      <h1 id="general" tabIndex={-1}>Настройки</h1>
      <GeneralSettings />
      <KnivesTableEditor />
    </main>
  </>;
}

const root = document.getElementById('app');
if (root) render(<ErrorBoundary><OptionsPage /></ErrorBoundary>, root);
