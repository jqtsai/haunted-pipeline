// Browser entry point.
import './theme.css';
import { applyTokens } from './tokens';
import { mountApp } from './app';
import { DEFAULT_EXAMPLE_ID, findExample } from '../examples';

applyTokens(document.documentElement);
mountApp(findExample(DEFAULT_EXAMPLE_ID)!.source);
