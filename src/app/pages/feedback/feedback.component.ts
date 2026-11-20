import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-feedback-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './feedback.component.html'
})
export class FeedbackPageComponent extends PageBase {
  protected override readonly pageTitle = 'Feedback | Grand Royal Hotel';
}
