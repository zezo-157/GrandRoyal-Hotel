import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-register-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './register.component.html'
})
export class RegisterPageComponent extends PageBase {
  protected override readonly pageTitle = 'Register | Grand Royal Hotel';
}
