const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      message = err.detail || err.message || message;
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }
  return res.json();
}

export const api = {
  getDashboardStats: () => request('/dashboard/stats'),
  getAnalytics: () => request('/analytics'),

  processEmail: (payload) =>
    request('/emails/process', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  uploadBulkEmails: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return request('/emails/upload', {
      method: 'POST',
      body: formData,
    });
  },

  loadSampleInbox: () =>
    request('/emails/load-samples', {
      method: 'POST',
    }),

  getEmails: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.category && params.category !== 'ALL') qs.set('category', params.category);
    if (params.sentiment && params.sentiment !== 'ALL') qs.set('sentiment', params.sentiment);
    const query = qs.toString();
    return request(`/emails${query ? `?${query}` : ''}`);
  },

  updateEmailCategory: (emailId, category) =>
    request(`/emails/${emailId}/category`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category }),
    }),

  getTickets: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.category && params.category !== 'ALL') qs.set('category', params.category);
    if (params.urgency && params.urgency !== 'ALL') qs.set('urgency', params.urgency);
    if (params.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params.sla_status && params.sla_status !== 'ALL') qs.set('sla_status', params.sla_status);
    if (params.sort_by) qs.set('sort_by', params.sort_by);
    const query = qs.toString();
    return request(`/tickets${query ? `?${query}` : ''}`);
  },

  getTicketDetail: (ticketId) => request(`/tickets/${ticketId}`),

  updateTicket: (ticketId, payload) =>
    request(`/tickets/${ticketId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  updateTicketStatus: (ticketId, status) =>
    request(`/tickets/${ticketId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }),

  generateReply: (ticketId) =>
    request(`/tickets/${ticketId}/generate-reply`, {
      method: 'POST',
    }),

  getThreads: (search = '') => {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    return request(`/threads${qs}`);
  },

  getSLAOverview: () => request('/sla'),

  updateSLAConfig: (configurations) =>
    request('/sla/configuration', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ configurations }),
    }),

  getSettings: () => request('/settings'),

  updateSettings: (settings) =>
    request('/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings }),
    }),
};
