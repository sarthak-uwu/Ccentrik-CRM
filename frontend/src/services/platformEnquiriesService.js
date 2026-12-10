import { auth } from "../firebase";

const API = (import.meta.env.VITE_API_URL ?? import.meta.env.VITE_BACKEND_URL ?? "http://localhost:5000").replace(/^﻿/, "");

async function authHeaders() {
  const token = await auth.currentUser?.getIdToken();
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

async function req(path, options = {}) {
  const res = await fetch(`${API}/api/platform-enquiry-admin${path}`, {
    ...options,
    headers: { ...(await authHeaders()), ...(options.headers || {}) },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || "Request failed");
  return json;
}

export const platformEnquiriesService = {
  async getAll({ platform, formType, status, country, search, dateFrom, dateTo, page = 1, limit = 25, sort = "created_at", order = "desc" } = {}) {
    const params = new URLSearchParams({ page, limit, sort, order });
    if (platform && platform !== "all") params.set("platform", platform);
    if (formType) params.set("form_type", formType);
    if (status)   params.set("status", status);
    if (country)  params.set("country", country);
    if (search)   params.set("search", search);
    if (dateFrom) params.set("date_from", dateFrom);
    if (dateTo)   params.set("date_to", dateTo);
    return req(`?${params}`);
  },

  async getStats({ platform } = {}) {
    const params = new URLSearchParams();
    if (platform && platform !== "all") params.set("platform", platform);
    return req(`/stats?${params}`);
  },

  async getById(id) {
    return req(`/${id}`);
  },

  async updateStatus(id, status, note) {
    return req(`/${id}/status`, { method: "PATCH", body: JSON.stringify({ status, note }) });
  },

  async assign(id, assignedTo) {
    return req(`/${id}/assign`, { method: "PATCH", body: JSON.stringify({ assigned_to: assignedTo }) });
  },

  async addNote(id, note) {
    return req(`/${id}/notes`, { method: "POST", body: JSON.stringify({ note }) });
  },

  async getIntegrations() {
    const json = await req(`/integrations/list`);
    return Array.isArray(json) ? json : json.data || [];
  },

  async toggleIntegration(platform, enabled) {
    return req(`/integrations/${platform}`, { method: "PATCH", body: JSON.stringify({ enabled }) });
  },

  async regenerateCredential(platform) {
    return req(`/integrations/${platform}/regenerate`, { method: "POST" });
  },

  async getIntegrationLogs(platform, { page = 1, limit = 25, status } = {}) {
    const params = new URLSearchParams({ page, limit });
    if (status) params.set("status", status);
    return req(`/integrations/${platform}/logs?${params}`);
  },

  async testConnection(platform) {
    return req(`/integrations/${platform}/test`, { method: "POST" });
  },
};
