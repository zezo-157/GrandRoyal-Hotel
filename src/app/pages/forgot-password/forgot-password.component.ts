import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-forgot-password-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './forgot-password.component.html'
})
export class ForgotPasswordPageComponent extends PageBase {
  protected override readonly pageTitle = 'Forgot Password | Grand Royal Hotel';
}
