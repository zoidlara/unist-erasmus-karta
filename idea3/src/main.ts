import { mount } from 'svelte';
import App from './App.svelte';
import '@fontsource-variable/archivo/wdth.css';
import './app.css';

mount(App, { target: document.getElementById('app')!, intro: true });
