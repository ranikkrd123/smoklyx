// Request helpers shared by the routes: validation, errors and the async wrapper.

export class HttpError extends Error {
    constructor(status, message, extra = {}) {
        super(message);
        this.status = status;
        this.extra = extra;
    }
}

/** A failed form: { field: 'message' } becomes the 422 answer the screens read. */
export class ValidationError extends HttpError {
    constructor(errors) {
        const first = Object.values(errors)[0];
        super(422, Array.isArray(first) ? first[0] : first);
        this.extra = { errors: Object.fromEntries(Object.entries(errors).map(([k, v]) => [k, Array.isArray(v) ? v : [v]])) };
    }
}

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const label = (field) => field.replace(/_/g, ' ');
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

/**
 * Check a request body against simple rules and return only the fields that were described.
 * Rules per field: required, sometimes, nullable, string, integer, numeric, boolean, email,
 * min, max, in, confirmed.
 */
export function validate(body, rules) {
    const src = body && typeof body === 'object' ? body : {};
    const errors = {};
    const out = {};

    for (const [field, r] of Object.entries(rules)) {
        let v = src[field];
        const present = Object.prototype.hasOwnProperty.call(src, field);
        if (typeof v === 'string' && r.trim !== false) v = v.trim();
        const empty = v === undefined || v === null || v === '';

        if (empty) {
            if (r.required) errors[field] = `The ${label(field)} field is required.`;
            else if (present && (r.nullable || !r.sometimes)) out[field] = null;
            continue;
        }

        if (r.integer) {
            const n = Number(v);
            if (!Number.isInteger(n)) {
                errors[field] = `The ${label(field)} field must be an integer.`;
                continue;
            }
            v = n;
        } else if (r.numeric) {
            const n = Number(v);
            if (!Number.isFinite(n)) {
                errors[field] = `The ${label(field)} field must be a number.`;
                continue;
            }
            v = n;
        } else if (r.boolean) {
            if (![true, false, 1, 0, '1', '0', 'true', 'false'].includes(v)) {
                errors[field] = `The ${label(field)} field must be true or false.`;
                continue;
            }
            v = [true, 1, '1', 'true'].includes(v);
        } else if (r.string || r.email) {
            if (typeof v !== 'string') {
                errors[field] = `The ${label(field)} field must be a string.`;
                continue;
            }
        }

        if (r.email) {
            v = v.toLowerCase();
            if (!isEmail(v)) {
                errors[field] = `The ${label(field)} field must be a valid email address.`;
                continue;
            }
        }
        const size = typeof v === 'number' ? v : String(v).length;
        const unit = typeof v === 'number' ? '' : ' characters';
        if (r.min !== undefined && size < r.min) {
            errors[field] = `The ${label(field)} field must be at least ${r.min}${unit}.`;
            continue;
        }
        if (r.max !== undefined && size > r.max) {
            errors[field] = `The ${label(field)} field must not be greater than ${r.max}${unit}.`;
            continue;
        }
        if (r.in && !r.in.includes(v)) {
            errors[field] = `The selected ${label(field)} is invalid.`;
            continue;
        }
        if (r.confirmed && v !== src[`${field}_confirmation`]) {
            errors[field] = `The ${label(field)} field confirmation does not match.`;
            continue;
        }
        out[field] = v;
    }

    if (Object.keys(errors).length) throw new ValidationError(errors);
    return out;
}

export const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

// The rule every new password has to meet.
export const passwordRule = { required: true, string: true, min: 8, max: 255, confirmed: true, trim: false };
