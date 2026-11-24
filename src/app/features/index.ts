import { UiFeature } from './ui.feature';
import { AccountFeature } from './account.feature';
import { BookingsFeature } from './bookings.feature';
import { ReceptionFeature } from './reception.feature';
import { RoomsFeature } from './rooms.feature';
import { StaffFeature } from './staff.feature';
import { OperationsFeature } from './operations.feature';
import { AdminFeature } from './admin.feature';
import { GuestFeature } from './guest.feature';

export interface Features {
  ui: UiFeature;
  account: AccountFeature;
  bookings: BookingsFeature;
  reception: ReceptionFeature;
  rooms: RoomsFeature;
  staff: StaffFeature;
  operations: OperationsFeature;
  admin: AdminFeature;
  guest: GuestFeature;
}

/** Creates every feature once per page (must run in an injection context, i.e. a component constructor). */
export function createFeatures(): Features {
  const f = { ui: new UiFeature(), account: new AccountFeature(), bookings: new BookingsFeature(), reception: new ReceptionFeature(), rooms: new RoomsFeature(), staff: new StaffFeature(), operations: new OperationsFeature(), admin: new AdminFeature(), guest: new GuestFeature() } as Features;
  Object.values(f).forEach(x => (x.f = f));
  return f;
}
