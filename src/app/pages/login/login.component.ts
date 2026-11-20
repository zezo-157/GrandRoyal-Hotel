import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './login.component.html'
})
export class LoginPageComponent extends PageBase {
  protected override readonly pageTitle = 'Login | Grand Royal Hotel';
}
