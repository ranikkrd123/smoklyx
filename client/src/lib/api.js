// One small client for the API. Every call sends the session cookie and the
// header the server uses to tell our own pages from other sites.

export class ApiError extends Error {
    constructor(status, data) {
        super(firstMessage(data) || `Request failed (${status})`);
        this.status = status;
        this.data = data || {};
        this.errors = this.data.errors || {};
    }
}

/** The clearest single line out of an error answer: a field message first, then the general one. */
export function firstMessage(data) {
    if (!data || typeof data !== 'object') return '';
    if (data.errors && typeof data.errors === 'object') {
        const first = Object.values(data.errors).flat().find(Boolean);
        if (first) return String(first);
    }
    return data.message ? String(data.message) : '';
}

export const JSON_HEADERS = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
};

let onUnauthorized = null;
export function setUnauthorizedHandler(fn) {
    onUnauthorized = fn;
}

export async function request(method, url, body) {
    let res;
    try {
        res = await fetch(url, {
            method,
            headers: JSON_HEADERS,
            credentials: 'same-origin',
            body: body === undefined ? undefined : JSON.stringify(body),
        });
    } catch {
        throw new ApiError(0, { message: 'Could not reach the server. Check your connection and try again.' });
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        if (res.status === 401 && onUnauthorized && !url.startsWith('/api/auth/')) onUnauthorized(data);
        throw new ApiError(res.status, data);
    }
    return data;
}

export const api = {
    get: (url) => request('GET', url),
    post: (url, body = {}) => request('POST', url, body),
    patch: (url, body = {}) => request('PATCH', url, body),
    put: (url, body = {}) => request('PUT', url, body),
    delete: (url, body) => request('DELETE', url, body),
};
