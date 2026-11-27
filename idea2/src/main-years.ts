// "godine" page: the same subway map, with mobilities per calendar year (2021–2024) and a year bar.
import { mount } from 'svelte';
import '@fontsource-variable/archivo/wdth.css';
import './app.css';
import App from './App.svelte';

const app = mount(App, { target: document.getElementById('app')!, props: { mode: 'years' } });

export default app;
