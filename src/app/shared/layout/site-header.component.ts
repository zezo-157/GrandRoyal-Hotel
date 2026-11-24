import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { HotelApiService } from '../../core/services/hotel-api.service';
import { ANNOUNCEMENT, PORTAL_LINKS, PUBLIC_LINKS, portalFor } from './nav.config';

@Component({
  selector: 'app-site-header',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <div class="announcement"><p><span>✦</span> {{ banner() }} <span>✦</span></p></div>
    <header class="site-header">
      <nav aria-label="Main navigation" class="navbar container" [class.nav-open]="menuOpen()">
        <a class="brand" routerLink="/">GRAND ROYAL</a>
        <button class="nav-toggle" type="button" [attr.aria-label]="menuOpen() ? 'Close menu' : 'Open menu'"
                [attr.aria-expanded]="menuOpen()" aria-controls="nav-links" (click)="menuOpen.set(!menuOpen())">
          <span></span><span></span><span></span>
        </button>
        <ul class="nav-links" id="nav-links">
          @for (link of links(); track link.path) {
            <li><a [routerLink]="link.path" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: !!link.exact }">{{ link.label }}</a></li>
          }
        </ul>
        @if (portal() === 'public') {
          <div class="nav-auth">
            @if (loggedIn()) {
              <a class="nav-login" routerLink="/guest-dashboard">ACCOUNT</a>
              <a class="nav-login" routerLink="/change-password">PASSWORD</a>
              <a class="nav-register logout-link" href="/login" (click)="logout($event)">LOG OUT</a>
            } @else {
              <a class="nav-login" routerLink="/login" queryParamsHandling="preserve">LOGIN</a>
              <a class="nav-register" routerLink="/register" queryParamsHandling="preserve">REGISTER</a>
            }
          </div>
          <a class="nav-cta" routerLink="/booking">BOOK YOUR STAY</a>
        } @else {
          <a class="nav-cta logout-link" href="/login" (click)="logout($event)">LOG OUT</a>
        }
      </nav>
    </header>
  `,
})
export class SiteHeaderComponent {
  private readonly router = inject(Router);
  private readonly session = inject(AuthSessionService);
  private readonly api = inject(HotelApiService);

  protected readonly menuOpen = signal(false);
  private readonly url = toSignal(
    this.router.events.pipe(filter(e => e instanceof NavigationEnd), map(() => this.router.url)),
    { initialValue: this.router.url },
  );

  protected readonly loggedIn = computed(() => (this.url(), this.session.isAuthenticated));
  protected readonly portal = computed(() => portalFor(this.url(), this.session.currentUser?.roles ?? []));
  protected readonly banner = computed(() => ANNOUNCEMENT[this.portal()]);
  protected readonly links = computed(() => (this.portal() === 'public' ? PUBLIC_LINKS : PORTAL_LINKS[this.portal() as 'admin']));

  constructor() {
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.menuOpen.set(false));
  }

  @HostListener('document:keydown.escape')
  protected closeMenu(): void { this.menuOpen.set(false); }

  protected logout(event: Event): void {
    event.preventDefault();
    const finish = () => { this.session.clearLocalSession(); void this.router.navigateByUrl('/login'); };
    this.api.logout().subscribe({ next: finish, error: finish });
  }
}
