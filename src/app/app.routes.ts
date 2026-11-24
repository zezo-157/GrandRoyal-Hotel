import { Routes } from '@angular/router';
import { roleGuard } from './core/services/auth.guard';
import { SiteLayoutComponent } from './shared/layout/site-layout.component';

export const routes: Routes = [
  {
    path: '',
    component: SiteLayoutComponent,
    children: [
    { path: '', pathMatch: 'full', loadComponent: () => import('./pages/home/home.component').then(m => m.HomePageComponent) },
    { path: 'about', loadComponent: () => import('./pages/about/about.component').then(m => m.AboutPageComponent) },
    { path: 'admin-dashboard', loadComponent: () => import('./pages/admin-dashboard/admin-dashboard.component').then(m => m.AdminDashboardPageComponent), canActivate: [roleGuard], data: { roles: ['Admin'] } },
    { path: 'booking-details', loadComponent: () => import('./pages/booking-details/booking-details.component').then(m => m.BookingDetailsPageComponent), canActivate: [roleGuard], data: { roles: ['Guest', 'Admin', 'Receptionist'] } },
    { path: 'booking-history', loadComponent: () => import('./pages/booking-history/booking-history.component').then(m => m.BookingHistoryPageComponent), canActivate: [roleGuard], data: { roles: ['Guest'] } },
    { path: 'booking-management', loadComponent: () => import('./pages/booking-management/booking-management.component').then(m => m.BookingManagementPageComponent), canActivate: [roleGuard], data: { roles: ['Admin', 'Receptionist'] } },
    { path: 'booking', loadComponent: () => import('./pages/booking/booking.component').then(m => m.BookingPageComponent), canActivate: [roleGuard], data: { roles: ['Guest'] } },
    { path: 'cancel-booking', loadComponent: () => import('./pages/cancel-booking/cancel-booking.component').then(m => m.CancelBookingPageComponent), canActivate: [roleGuard], data: { roles: ['Guest'] } },
    { path: 'contact', loadComponent: () => import('./pages/contact/contact.component').then(m => m.ContactPageComponent) },
    { path: 'executive-details', loadComponent: () => import('./pages/executive-details/executive-details.component').then(m => m.ExecutiveDetailsPageComponent) },
    { path: 'feedback', loadComponent: () => import('./pages/feedback/feedback.component').then(m => m.FeedbackPageComponent), canActivate: [roleGuard], data: { roles: ['Guest'] } },
    { path: 'forgot-password', loadComponent: () => import('./pages/forgot-password/forgot-password.component').then(m => m.ForgotPasswordPageComponent) },
    { path: 'guest-dashboard', loadComponent: () => import('./pages/guest-dashboard/guest-dashboard.component').then(m => m.GuestDashboardPageComponent), canActivate: [roleGuard], data: { roles: ['Guest'] } },
    { path: 'hotel-services', loadComponent: () => import('./pages/hotel-services/hotel-services.component').then(m => m.HotelServicesPageComponent), canActivate: [roleGuard], data: { roles: ['Guest'] } },
    { path: 'invoice-management', loadComponent: () => import('./pages/invoice-management/invoice-management.component').then(m => m.InvoiceManagementPageComponent), canActivate: [roleGuard], data: { roles: ['Admin', 'Receptionist'] } },
    { path: 'login', loadComponent: () => import('./pages/login/login.component').then(m => m.LoginPageComponent) },
    { path: 'modify-booking', loadComponent: () => import('./pages/modify-booking/modify-booking.component').then(m => m.ModifyBookingPageComponent), canActivate: [roleGuard], data: { roles: ['Guest'] } },
    { path: 'my-service-requests', loadComponent: () => import('./pages/my-service-requests/my-service-requests.component').then(m => m.MyServiceRequestsPageComponent), canActivate: [roleGuard], data: { roles: ['Guest'] } },
    { path: 'policy-management', loadComponent: () => import('./pages/policy-management/policy-management.component').then(m => m.PolicyManagementPageComponent), canActivate: [roleGuard], data: { roles: ['Admin'] } },
    { path: 'presidential-details', loadComponent: () => import('./pages/presidential-details/presidential-details.component').then(m => m.PresidentialDetailsPageComponent) },
    { path: 'receptionist-dashboard', loadComponent: () => import('./pages/receptionist-dashboard/receptionist-dashboard.component').then(m => m.ReceptionistDashboardPageComponent), canActivate: [roleGuard], data: { roles: ['Admin', 'Receptionist'] } },
    { path: 'reset-password', loadComponent: () => import('./pages/reset-password/reset-password.component').then(m => m.ResetPasswordPageComponent) },
    { path: 'change-password', loadComponent: () => import('./pages/change-password/change-password.component').then(m => m.ChangePasswordPageComponent), canActivate: [roleGuard] },
    { path: 'register', loadComponent: () => import('./pages/register/register.component').then(m => m.RegisterPageComponent) },
    { path: 'room-details', loadComponent: () => import('./pages/room-details/room-details.component').then(m => m.RoomDetailsPageComponent) },
    { path: 'room-management', loadComponent: () => import('./pages/room-management/room-management.component').then(m => m.RoomManagementPageComponent), canActivate: [roleGuard], data: { roles: ['Admin'] } },
    { path: 'rooms', loadComponent: () => import('./pages/rooms/rooms.component').then(m => m.RoomsPageComponent) },
    { path: 'service-requests-management', loadComponent: () => import('./pages/service-requests-management/service-requests-management.component').then(m => m.ServiceRequestsManagementPageComponent), canActivate: [roleGuard], data: { roles: ['Admin'] } },
    { path: 'staff-dashboard', loadComponent: () => import('./pages/staff-dashboard/staff-dashboard.component').then(m => m.StaffDashboardPageComponent), canActivate: [roleGuard], data: { roles: ['Admin', 'Staff', 'Housekeeping', 'Maintenance'] } },
    { path: 'staff-management', loadComponent: () => import('./pages/staff-management/staff-management.component').then(m => m.StaffManagementPageComponent), canActivate: [roleGuard], data: { roles: ['Admin'] } },
    ],
  },
  { path: '**', redirectTo: '' },
];
