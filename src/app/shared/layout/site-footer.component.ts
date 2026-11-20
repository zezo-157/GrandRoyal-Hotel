import { Component, computed, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { footerFor, portalFor } from './nav.config';

@Component({
  selector: 'app-site-footer',
  standalone: true,
  template: `
    @switch (variant()) {
      @case ('brand') {
        <footer class="site-footer">
          <h2>GRAND ROYAL HOTEL</h2>
          <p>Luxury. Comfort. Excellence.</p>
          <p class="copyright">© {{ year }} Grand Royal Hotel. All Rights Reserved.</p>
        </footer>
      }
      @case ('auth') { <footer class="auth-footer"><p>© {{ year }} Grand Royal Hotel. All Rights Reserved.</p></footer> }
      @case ('booking') { <footer class="booking-footer"><p>© {{ year }} Grand Royal Hotel. All Rights Reserved.</p></footer> }
      @default { <footer class="site-footer"><div class="container"><p>© {{ year }} Grand Royal Hotel. All Rights Reserved.</p></div></footer> }
    }
  `,
})
export class SiteFooterComponent {
  private readonly router = inject(Router);
  private readonly session = inject(AuthSessionService);
  protected readonly year = new Date().getFullYear();
  private readonly url = toSignal(
    this.router.events.pipe(filter(e => e instanceof NavigationEnd), map(() => this.router.url)),
    { initialValue: this.router.url },
  );
  protected readonly variant = computed(() =>
    footerFor(this.url(), portalFor(this.url(), this.session.currentUser?.roles ?? [])));
}
