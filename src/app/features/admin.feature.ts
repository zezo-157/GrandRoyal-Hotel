import { FeatureBase } from './feature-base';

/** Admin dashboard numbers, reports, hotel policies. */
export class AdminFeature extends FeatureBase {
  /** Returns true when one of this feature's forms was handled. */
  submit(event: Event, form: HTMLFormElement): boolean {
    if (form.classList.contains('admin-report-form')) { this.submit0(event, form); return true; }
    if (form.classList.contains('policy-form')) { this.submit1(event, form); return true; }
    return false;
  }

  private submit0(event: Event, form: HTMLFormElement): void {
    event.preventDefault();
    const from = form.querySelector<HTMLInputElement>('#report-from')?.value ?? '';
    const to = form.querySelector<HTMLInputElement>('#report-to')?.value ?? '';
    const reportType = form.querySelector<HTMLSelectElement>('#report-type')?.value as 'occupancy' | 'revenue' | 'bookings' | 'operations';
    const output = document.querySelector<HTMLElement>('#admin-report-results');
    if (!from || !to || to < from) { this.notify('Choose a valid report date range.'); return; }
    if (output) output.textContent = 'Generating report…';
    this.hotelApi.getAdminReport({ from, to, reportType }).subscribe({
      next: (response) => {
        if (!output) return; output.replaceChildren();
        const heading = document.createElement('h3'); heading.textContent = `${response.data.reportType} report (${response.data.from} to ${response.data.to})`; output.appendChild(heading);
        const generated = document.createElement('p'); generated.textContent = `Generated: ${new Date(response.data.generatedAt).toLocaleString()}`; output.appendChild(generated);
        const reportMetrics = document.querySelectorAll<HTMLElement>('.admin-reports-grid .admin-report-item h3');
        const reportBars = document.querySelectorAll<HTMLElement>('.admin-reports-grid .admin-progress > div');
        const summary = response.data.summary;
        if (typeof summary?.occupancyRate === 'number' && reportMetrics[0]) { reportMetrics[0].textContent = `${summary.occupancyRate.toFixed(1)}%`; if (reportBars[0]) reportBars[0].style.width = `${Math.max(0, Math.min(100, summary.occupancyRate))}%`; }
        if (typeof summary?.taskCompletionRate === 'number' && reportMetrics[2]) { reportMetrics[2].textContent = `${summary.taskCompletionRate.toFixed(1)}%`; if (reportBars[2]) reportBars[2].style.width = `${Math.max(0, Math.min(100, summary.taskCompletionRate))}%`; }
        if (!response.data.rows.length) { const empty = document.createElement('p'); empty.textContent = 'No report data was returned for this period.'; output.appendChild(empty); return; }
        const keys = [...new Set(response.data.rows.flatMap(row => Object.keys(row)))];
        const table = document.createElement('table'); table.className = 'admin-table';
        const head = document.createElement('thead'); const headerRow = document.createElement('tr'); keys.forEach(key => { const cell = document.createElement('th'); cell.textContent = key; headerRow.appendChild(cell); }); head.appendChild(headerRow); table.appendChild(head);
        const body = document.createElement('tbody'); response.data.rows.forEach(record => { const row = document.createElement('tr'); keys.forEach(key => { const cell = document.createElement('td'); cell.textContent = record[key] === null || record[key] === undefined ? '—' : String(record[key]); row.appendChild(cell); }); body.appendChild(row); }); table.appendChild(body); output.appendChild(table);
      },
      error: () => { if (output) output.textContent = 'Report generation failed. Check admin permissions and API connection.'; }
    });
    return;
  }

  private submit1(event: Event, form: HTMLFormElement): void {
    event.preventDefault();
    const title = form.querySelector<HTMLInputElement>('#policy-title')?.value.trim() ?? '';
    const category = form.querySelector<HTMLSelectElement>('#policy-category')?.value.trim() ?? '';
    const description = form.querySelector<HTMLTextAreaElement>('#policy-description')?.value.trim() ?? '';
    const status = form.querySelector<HTMLSelectElement>('#policy-status')?.value ?? 'Active';
    const policyType = category || title;
    const policyText = title && description ? `${title}\n\n${description}` : (description || title);
    const isActive = status.toLowerCase() === 'active';
    const policyId = Number(form.dataset['policyId'] || 0);
    const request = policyId > 0
      ? this.hotelApi.updatePolicy(policyId, { policyType, policyText, isActive })
      : this.hotelApi.createPolicy({ policyType, policyText, isActive });
    request.subscribe({
      next: () => {
        form.reset(); delete form.dataset['policyId'];
        const heading = document.querySelector<HTMLElement>('.policy-form-section h2');
        if (heading) heading.textContent = 'Add New Policy';
        const submit = form.querySelector<HTMLButtonElement>('.policy-save-btn');
        if (submit) submit.textContent = 'SAVE POLICY';
        this.loadAdminPolicies();
        this.notify('Policy saved successfully on the hotel server.');
      },
      error: () => this.notify('The policy could not be saved. Confirm that the admin API is running and that your account has permission.')
    });
    return;
  }

  /** Returns true when a button of this feature was clicked and handled. */
  click(event: MouseEvent, target: Element): boolean {
    const policyResetButton = target.closest<HTMLButtonElement>('.policy-reset-btn');
    if (policyResetButton) { this.click0(event, target, policyResetButton); return true; }
    const policyEditButton = target.closest<HTMLButtonElement>('.policy-edit-btn');
    if (policyEditButton) { this.click1(event, target, policyEditButton); return true; }
    return false;
  }

  private click0(event: MouseEvent, target: Element, policyResetButton: HTMLButtonElement): void {
    const form = policyResetButton.closest<HTMLFormElement>('.policy-form');
    if (form) {
      delete form.dataset['policyId'];
      const heading = document.querySelector<HTMLElement>('.policy-form-section h2');
      if (heading) heading.textContent = 'Add New Policy';
      const submit = form.querySelector<HTMLButtonElement>('.policy-save-btn');
      if (submit) submit.textContent = 'SAVE POLICY';
    }
    return;
  }

  private click1(event: MouseEvent, target: Element, policyEditButton: HTMLButtonElement): void {
    const policyId = Number(policyEditButton.dataset['policyId'] || 0);
    const card = policyEditButton.closest<HTMLElement>('.policy-card');
    const form = document.querySelector<HTMLFormElement>('.policy-form');
    if (!form || !card || policyId <= 0) { this.notify('This is sample policy content. Load policies from the admin API before editing it.'); return; }
    const title = card.querySelector('h3')?.textContent?.trim() ?? '';
    const category = card.querySelector('.policy-category')?.textContent?.trim() ?? '';
    const description = card.querySelector('p')?.textContent?.trim() ?? '';
    const titleInput = form.querySelector<HTMLInputElement>('#policy-title');
    const categoryInput = form.querySelector<HTMLSelectElement>('#policy-category');
    const descriptionInput = form.querySelector<HTMLTextAreaElement>('#policy-description');
    const statusInput = form.querySelector<HTMLSelectElement>('#policy-status');
    if (titleInput) titleInput.value = title;
    if (categoryInput) categoryInput.value = category;
    if (descriptionInput) descriptionInput.value = description;
    if (statusInput) statusInput.value = card.querySelector('.policy-inactive') ? 'Inactive' : 'Active';
    form.dataset['policyId'] = String(policyId);
    const heading = document.querySelector<HTMLElement>('.policy-form-section h2');
    if (heading) heading.textContent = 'Edit Policy';
    const submit = form.querySelector<HTMLButtonElement>('.policy-save-btn');
    if (submit) submit.textContent = 'UPDATE POLICY';
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  loadAdminPolicies(): void {
    const grid = document.querySelector<HTMLElement>('.policy-grid');
    if (!grid) return;
    this.hotelApi.getAdminPolicies().subscribe({
      next: (response) => {
        grid.replaceChildren();
        if (!response.data.length) { const empty = document.createElement('p'); empty.className = 'empty-state'; empty.textContent = 'No hotel policies have been added yet.'; grid.appendChild(empty); }
        response.data.forEach((policy) => {
          const card = document.createElement('article'); card.className = 'policy-card';
          const top = document.createElement('div'); top.className = 'policy-card-top';
          const category = document.createElement('span'); category.className = 'policy-category'; category.textContent = policy.policyType;
          const active = document.createElement('span'); active.className = policy.isActive ? 'policy-active' : 'policy-inactive'; active.textContent = policy.isActive ? 'Active' : 'Inactive';
          top.append(category, active);
          const heading = document.createElement('h3'); heading.textContent = policy.policyText.split('\n')[0] || policy.policyType;
          const description = document.createElement('p'); description.textContent = policy.policyText.split('\n').slice(1).join(' ').trim() || policy.policyText;
          const footer = document.createElement('div'); footer.className = 'policy-card-footer';
          const updated = document.createElement('span'); updated.textContent = 'Loaded from hotel API';
          const edit = document.createElement('button'); edit.className = 'policy-edit-btn'; edit.type = 'button'; edit.textContent = 'EDIT POLICY'; edit.dataset['policyId'] = String(policy.policyId);
          footer.append(updated, edit); card.append(top, heading, description, footer); grid.appendChild(card);
        });
      },
      error: () => { const empty = document.createElement('p'); empty.className = 'empty-state'; empty.textContent = 'Live hotel policies are unavailable. Check the hotel API connection.'; grid.replaceChildren(empty); }
    });
  }

  loadAdminDashboardStats(): void {
    const cards = document.querySelectorAll<HTMLElement>('.admin-stats-grid .admin-stat-card h3');
    if (!cards.length) return;
    const set = (index: number, value: string) => { if (cards[index]) cards[index].textContent = value; };
    set(5, '—');
    const today = this.f.ui.toIsoDate(new Date());
    const monthStart = `${today.slice(0, 7)}-01`;
    this.hotelApi.getAdminReport({ from: monthStart, to: today, reportType: 'revenue' }).subscribe({
      next: response => {
        const total = response.data.summary?.totalRevenue;
        const currency = response.data.summary?.currency || '';
        set(5, typeof total === 'number' && Number.isFinite(total) ? `${currency ? `${currency} ` : ''}${total.toLocaleString(undefined, { maximumFractionDigits: 2 })}` : 'See Reports');
        const reportMetric = document.querySelector<HTMLElement>('.admin-reports-grid .admin-report-item:nth-child(3) h3');
        const reportBar = document.querySelector<HTMLElement>('.admin-reports-grid .admin-report-item:nth-child(3) .admin-progress > div');
        const taskRate = response.data.summary?.taskCompletionRate;
        if (typeof taskRate === 'number' && reportMetric) { reportMetric.textContent = `${taskRate.toFixed(1)}%`; if (reportBar) reportBar.style.width = `${Math.max(0, Math.min(100, taskRate))}%`; }
      },
      error: () => {
        set(5, 'Unavailable');
        const taskMetric = document.querySelector<HTMLElement>('.admin-reports-grid .admin-report-item:nth-child(3) h3');
        if (taskMetric) taskMetric.textContent = 'Unavailable';
      }
    });
  }

  populateAdminIdentity(): void {
    const user = this.authSession.currentUser;
    if (!user || !document.querySelector('.admin-welcome')) return;
    const heading = document.querySelector<HTMLElement>('.admin-welcome h2');
    if (heading) heading.textContent = `Welcome Back, ${user.fullName}`;
  }

}
