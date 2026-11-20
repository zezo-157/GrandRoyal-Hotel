import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-contact-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './contact.component.html'
})
export class ContactPageComponent extends PageBase {
  protected override readonly pageTitle = 'Contact | Grand Royal Hotel';
}
