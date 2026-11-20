import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SiteHeaderComponent } from './site-header.component';
import { SiteFooterComponent } from './site-footer.component';

/** Wraps every page: banner + header on top, footer at the bottom. Pages only hold their own content. */
@Component({
  selector: 'app-site-layout',
  standalone: true,
  imports: [RouterOutlet, SiteHeaderComponent, SiteFooterComponent],
  template: `<app-site-header /><router-outlet /><app-site-footer />`,
})
export class SiteLayoutComponent {}
