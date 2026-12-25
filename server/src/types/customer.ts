import type { Document, Types } from 'mongoose';

export interface ICustomer extends Document {
    _id: Types.ObjectId;
    email: string;
    name: string | null;
    /** scrypt hash from the `passwords` port. Never leaves the server. */
    passwordHash: string;
    createdAt: Date;
    updatedAt: Date;
}

/** A shop session. Only the sha256 of the bearer token is stored. */
export interface ISession extends Document {
    _id: Types.ObjectId;
    customerId: Types.ObjectId;
    tokenHash: string;
    expiresAt: Date;
    createdAt: Date;
}

/** Shape returned to the client — never the raw document. */
export interface CustomerResponse {
    _id: string;
    email: string;
    name: string | null;
}

export interface SessionResponse {
    token: string;
    expiresAt: string;
}
