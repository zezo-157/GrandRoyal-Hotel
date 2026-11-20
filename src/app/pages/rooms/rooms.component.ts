import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-rooms-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './rooms.component.html'
})
export class RoomsPageComponent extends PageBase {
  protected override readonly pageTitle = 'Rooms | Grand Royal Hotel';
}
