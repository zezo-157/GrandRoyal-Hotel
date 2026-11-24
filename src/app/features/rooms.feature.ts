import { FeatureBase } from './feature-base';

/** Admin room management, room-type prices, and the public room-type cards. */
export class RoomsFeature extends FeatureBase {
  /** Returns true when one of this feature's forms was handled. */
  submit(event: Event, form: HTMLFormElement): boolean {
    if (form.classList.contains('add-room-form')) { this.submit0(event, form); return true; }
    if (form.classList.contains('room-type-price-form')) { this.submit1(event, form); return true; }
    return false;
  }

  private submit0(event: Event, form: HTMLFormElement): void {
    event.preventDefault();
    const value = (selector: string) => form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)?.value?.trim() ?? '';
    const roomNumber = value('#new-room-number'); const floor = Number(value('#new-room-floor'));
    const roomTypeId = Number(value('#new-room-type')); const status = value('#new-room-status') as 'Available' | 'Reserved' | 'Occupied' | 'Cleaning' | 'Maintenance';
    if (!roomNumber || !Number.isInteger(floor) || floor < 1 || !Number.isInteger(roomTypeId) || roomTypeId < 1 || !['Available', 'Reserved', 'Occupied', 'Cleaning', 'Maintenance'].includes(status)) { this.notify('Complete the room number, floor, room type, and status.'); return; }
    const command = { roomNumber, floor, roomTypeId, status };
    const roomId = Number(form.dataset['roomId'] || 0);
    const request = roomId > 0 ? this.hotelApi.updateRoom(roomId, command) : this.hotelApi.createRoom(command);
    request.subscribe({
      next: () => {
        form.reset(); delete form.dataset['roomId'];
        const heading = document.querySelector<HTMLElement>('.add-room-heading h2'); if (heading) heading.textContent = 'Add New Room';
        const submit = form.querySelector<HTMLButtonElement>('.save-room-btn'); if (submit) submit.textContent = 'SAVE NEW ROOM';
        this.loadAdminRooms(); this.notify(roomId > 0 ? 'Room updated on the hotel server.' : 'Room created on the hotel server.');
      },
      error: () => this.notify('Room could not be saved. Check the room type, room number, and admin API connection.')
    });
    return;
  }

  private submit1(event: Event, form: HTMLFormElement): void {
    event.preventDefault();
    const roomTypeId = Number(form.querySelector<HTMLSelectElement>('#price-room-type')?.value || 0);
    const basePrice = Number(form.querySelector<HTMLInputElement>('#room-type-base-price')?.value || 0);
    if (!Number.isInteger(roomTypeId) || roomTypeId <= 0 || !Number.isFinite(basePrice) || basePrice <= 0) { this.notify('Select a room type and enter a positive base price.'); return; }
    this.hotelApi.updateRoomTypePrice(roomTypeId, { basePrice }).subscribe({
      next: () => { this.notify('Room type base price updated on the hotel server.'); this.loadAdminRooms(); form.reset(); },
      error: () => this.notify('Room type price could not be updated. Check admin permissions and API connection.')
    });
    return;
  }

  /** Returns true when a button of this feature was clicked and handled. */
  click(event: MouseEvent, target: Element): boolean {
    const roomDeleteButton = target.closest<HTMLButtonElement>('.room-delete-btn');
    if (roomDeleteButton) { this.click0(event, target, roomDeleteButton); return true; }
    const roomEditLink = target.closest<HTMLAnchorElement>('.room-edit-btn');
    if (roomEditLink) { this.click1(event, target, roomEditLink); return true; }
    return false;
  }

  private click0(event: MouseEvent, target: Element, roomDeleteButton: HTMLButtonElement): void {
    const roomId = Number(roomDeleteButton.dataset['roomId'] || 0);
    if (!roomId) { this.notify('This is sample room data. It can be managed after the room list is loaded from the API.'); return; }
    if (!window.confirm('Deactivate this room? It will no longer be available for new bookings.')) return;
    this.hotelApi.deactivateRoom(roomId).subscribe({ next: () => { this.notify('Room deactivated on the hotel server.'); this.loadAdminRooms(); }, error: () => this.notify('Room could not be deactivated. It may have an active booking or maintenance task.') });
    return;
  }

  private click1(event: MouseEvent, target: Element, roomEditLink: HTMLAnchorElement): void {
    const roomId = Number(roomEditLink.dataset['roomId'] || 0);
    if (!roomId) { this.notify('This is sample room data. Load the room list from the API before editing.'); return; }
    const form = document.querySelector<HTMLFormElement>('.add-room-form'); if (!form) return;
    this.hotelApi.getAdminRooms().subscribe({
      next: (response) => {
        const room = response.data.find(item => item.roomId === roomId); if (!room) { this.notify('Room record was not found.'); return; }
        form.dataset['roomId'] = String(room.roomId);
        const set = (selector: string, value: string) => { const field = form.querySelector<HTMLInputElement | HTMLSelectElement>(selector); if (field) field.value = value; };
        set('#new-room-number', room.roomNumber); set('#new-room-floor', String(room.floor)); set('#new-room-type', String(room.roomTypeId)); set('#new-room-status', room.status);
        const typeSelect = form.querySelector<HTMLSelectElement>('#new-room-type'); if (typeSelect) this.updateRoomTypeFields(typeSelect);
        const heading = document.querySelector<HTMLElement>('.add-room-heading h2'); if (heading) heading.textContent = 'Edit Room';
        const submit = form.querySelector<HTMLButtonElement>('.save-room-btn'); if (submit) submit.textContent = 'UPDATE ROOM';
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      },
      error: () => this.notify('Room details could not be loaded from the server.')
    });
    return;
  }

  loadAdminRooms(): void {
    const managementBody = document.querySelector<HTMLTableSectionElement>('.room-management-table tbody');
    const overviewBody = document.querySelector<HTMLTableSectionElement>('#rooms .admin-room-overview-table tbody');
    if (!managementBody && !overviewBody) return;
    this.hotelApi.getAdminRooms().subscribe({
      next: response => {
        const count = document.querySelector<HTMLElement>('#rooms .admin-count');
        if (count) count.textContent = `${response.data.length} ROOMS`;
        const adminStats = document.querySelectorAll<HTMLElement>('.admin-stats-grid .admin-stat-card h3');
        if (adminStats[0]) adminStats[0].textContent = String(response.data.length);
        if (adminStats[2]) adminStats[2].textContent = String(response.data.filter(room => room.status === 'Available').length);
        const reportMetrics = document.querySelectorAll<HTMLElement>('.admin-reports-grid .admin-report-item h3');
        const reportBars = document.querySelectorAll<HTMLElement>('.admin-reports-grid .admin-progress > div');
        const totalRooms = response.data.length;
        const occupancyRate = totalRooms ? response.data.filter(room => room.status === 'Occupied').length / totalRooms * 100 : 0;
        const availabilityRate = totalRooms ? response.data.filter(room => room.status === 'Available').length / totalRooms * 100 : 0;
        if (reportMetrics[0]) reportMetrics[0].textContent = `${occupancyRate.toFixed(1)}%`;
        if (reportBars[0]) reportBars[0].style.width = `${occupancyRate}%`;
        if (reportMetrics[1]) reportMetrics[1].textContent = `${availabilityRate.toFixed(1)}%`;
        if (reportBars[1]) reportBars[1].style.width = `${availabilityRate}%`;
        const cleaningRoomSelect = document.querySelector<HTMLSelectElement>('#cleaning-room-id');
        if (cleaningRoomSelect) {
          cleaningRoomSelect.replaceChildren(new Option('Select room', ''));
          response.data.forEach(room => cleaningRoomSelect.add(new Option(`Room ${room.roomNumber} — ${room.status}`, String(room.roomId))));
        }
        if (managementBody) {
          managementBody.replaceChildren();
          if (!response.data.length) this.f.ui.renderTableMessage(managementBody, 7, 'No rooms are registered.');
          response.data.forEach(room => {
            const row = document.createElement('tr');
            const values = [`#${room.roomNumber}`, room.roomType?.typeName || `Type #${room.roomTypeId}`, String(room.floor), room.roomType ? `${room.roomType.capacity} Guests` : 'Not provided', room.roomType ? `${room.roomType.currency ? `${room.roomType.currency} ` : ''}${room.roomType.basePrice.toFixed(2)}` : 'Not provided'];
            values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
            const statusCell = document.createElement('td'); const status = document.createElement('span'); status.className = `room-admin-status ${room.status.toLowerCase()}`; status.textContent = room.status; statusCell.appendChild(status); row.appendChild(statusCell);
            const actions = document.createElement('td'); const edit = document.createElement('a'); edit.className = 'room-edit-btn'; edit.href = '#add-room'; edit.textContent = 'Edit'; edit.dataset['roomId'] = String(room.roomId); const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'room-delete-btn'; remove.textContent = 'Deactivate'; remove.dataset['roomId'] = String(room.roomId); actions.append(edit, remove); row.appendChild(actions); managementBody.appendChild(row);
          });
        }
        if (overviewBody) {
          overviewBody.replaceChildren();
          if (!response.data.length) this.f.ui.renderTableMessage(overviewBody, 5, 'No rooms are registered.');
          response.data.slice(0, 6).forEach(room => {
            const row = document.createElement('tr');
            const values = [`#${room.roomNumber}`, room.roomType?.typeName || `Type #${room.roomTypeId}`, String(room.floor), room.roomType ? `${room.roomType.currency ? `${room.roomType.currency} ` : ''}${room.roomType.basePrice.toFixed(2)}` : '—'];
            values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
            const statusCell = document.createElement('td'); const tag = document.createElement('span'); tag.className = `admin-status ${room.status.toLowerCase()}`; tag.textContent = room.status; statusCell.appendChild(tag); row.appendChild(statusCell); overviewBody.appendChild(row);
          });
        }
      },
      error: () => {
        if (managementBody) this.f.ui.renderTableMessage(managementBody, 7, 'Live room data could not be loaded. Check the hotel API connection.');
        if (overviewBody) this.f.ui.renderTableMessage(overviewBody, 5, 'Live room data could not be loaded.');
        const adminStats = document.querySelectorAll<HTMLElement>('.admin-stats-grid .admin-stat-card h3');
        if (adminStats[0]) adminStats[0].textContent = 'Unavailable';
        if (adminStats[2]) adminStats[2].textContent = 'Unavailable';
        document.querySelectorAll<HTMLElement>('.admin-reports-grid .admin-report-item h3').forEach(node => node.textContent = 'Unavailable');
        const cleaningRoomSelect = document.querySelector<HTMLSelectElement>('#cleaning-room-id');
        if (cleaningRoomSelect) cleaningRoomSelect.replaceChildren(new Option('Rooms unavailable — connect the hotel API', ''));
      }
    });
    const selects = ['#new-room-type', '#price-room-type'].map(selector => document.querySelector<HTMLSelectElement>(selector)).filter((item): item is HTMLSelectElement => item !== null);
    if (selects.length) this.hotelApi.getRoomTypes().subscribe({
      next: response => {
        selects.forEach(select => {
          select.replaceChildren(new Option('Select Room Type', ''));
          response.data.forEach(type => { const option = new Option(`${type.typeName} — ${type.capacity} guests — ${type.currency ? `${type.currency} ` : ''}${type.basePrice.toFixed(2)} per night`, String(type.roomTypeId)); option.dataset['capacity'] = String(type.capacity); option.dataset['basePrice'] = String(type.basePrice); select.add(option); });
        });
        const newRoomType = document.querySelector<HTMLSelectElement>('#new-room-type'); if (newRoomType) this.updateRoomTypeFields(newRoomType);
      },
      error: () => selects.forEach(select => select.replaceChildren(new Option('Room types unavailable — connect the hotel API', '')))
    });
  }

  updateRoomTypeFields(select: HTMLSelectElement): void {
    const option = select.selectedOptions[0];
    const capacity = document.querySelector<HTMLInputElement>('#new-room-capacity');
    const price = document.querySelector<HTMLInputElement>('#new-room-price');
    if (capacity) capacity.value = option?.dataset['capacity'] || '';
    if (price) price.value = option?.dataset['basePrice'] || '';
  }

  updateRoomTypePriceField(select: HTMLSelectElement): void {
    const option = select.selectedOptions[0];
    const price = document.querySelector<HTMLInputElement>('#room-type-base-price');
    if (price) price.value = option?.dataset['basePrice'] || '';
  }

  loadPublicRoomTypes(): void {
    const roomCards = Array.from(document.querySelectorAll<HTMLElement>('.rooms-list-card'));
    const detailSection = document.querySelector<HTMLElement>('.room-details-sidebar');
    if (!roomCards.length && !detailSection) return;
    this.hotelApi.getRoomTypes().subscribe({
      next: response => {
        const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '');
        const findType = (title: string) => {
          const key = normalize(title);
          return response.data.find(type => {
            const candidate = normalize(type.typeName);
            return candidate === key || key.includes(candidate) || candidate.includes(key);
          });
        };
        roomCards.forEach(card => {
          const title = card.querySelector('h3')?.textContent?.trim() || '';
          const type = findType(title);
          if (!type) return;
          const capacity = card.querySelector('.room-specs span:nth-child(2)');
          if (capacity) capacity.textContent = `${type.capacity} Guests`;
          const price = card.querySelector('.room-card-footer strong');
          if (price) price.textContent = `${type.currency ? `${type.currency} ` : ''}${type.basePrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        });
        if (detailSection) {
          const path = this.router.url.split('?')[0];
          const requestedName = path === '/executive-details' ? 'Executive' : (path === '/presidential-details' ? 'Presidential' : 'Deluxe');
          const type = findType(requestedName);
          if (type) {
            const priceHeading = detailSection.querySelector('h2');
            const amountNode = priceHeading?.firstChild;
            if (amountNode) amountNode.textContent = `${type.currency ? `${type.currency} ` : ''}${type.basePrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} `;
            const guestItem = Array.from(detailSection.querySelectorAll<HTMLElement>('.room-info-item')).find(item => item.querySelector('span')?.textContent?.trim().toLowerCase() === 'guests');
            const guestValue = guestItem?.querySelector('strong');
            if (guestValue) guestValue.textContent = `${type.capacity} Persons`;
          }
        }
        const count = document.querySelector<HTMLElement>('.rooms-listing-heading .rooms-count');
        if (count) count.textContent = `${response.data.length} ROOM TYPES`;
      },
      error: () => {
        roomCards.forEach(card => {
          const price = card.querySelector('.room-card-footer strong'); if (price) price.textContent = 'Unavailable';
          const capacity = card.querySelector('.room-specs span:nth-child(2)'); if (capacity) capacity.textContent = '— Guests';
        });
        if (detailSection) {
          const priceHeading = detailSection.querySelector('h2'); if (priceHeading?.firstChild) priceHeading.firstChild.textContent = 'Price unavailable ';
          const guestValue = Array.from(detailSection.querySelectorAll<HTMLElement>('.room-info-item')).find(item => item.querySelector('span')?.textContent?.trim().toLowerCase() === 'guests')?.querySelector('strong');
          if (guestValue) guestValue.textContent = '—';
        }
      }
    });
  }

}
