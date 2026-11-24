import { bootstrapApplication } from '@angular/platform-browser';
import { AppComponent } from './app/app.component';
import { appConfig } from './app/app.config';
import { environment } from './environments/environment';

// Free hosts put the API to sleep when idle. Waking it as soon as the page opens hides most of that delay.
if (environment.production) fetch('/api/health/live').catch(() => undefined);

bootstrapApplication(AppComponent, appConfig).catch((error) => console.error(error));
