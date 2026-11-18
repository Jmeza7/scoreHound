import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { demoActiva, instalarDemo } from './app/demo/demo-fantasy';

// /fantasy?demo=fantasy: una jornada de la NFL inventada para probar el directo de fantasy (ver demo/demo-fantasy.ts).
if (demoActiva()) instalarDemo();

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
