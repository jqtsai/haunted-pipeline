// Entry point for the browser UI. Panels are added in tasks 17-22.
export const APP_NAME = 'Haunted Pipeline';

const app = document.getElementById('app');
if (app) {
  app.dataset['ready'] = 'true';
}
