import { render } from 'preact';
import '../../shared/styles/theme.css';
import { AppPanel } from '../AppPanel';

const root = document.getElementById('app');
if (root) render(<AppPanel />, root);
