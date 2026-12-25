import type mongoose from 'mongoose';
import type { ISession } from '@type/customer';

export function buildSessionModel(mongoose: typeof import('mongoose')): mongoose.Model<ISession> {
    const { Schema } = mongoose;

    if (mongoose.models.Session) {
        return mongoose.models.Session as mongoose.Model<ISession>;
    }

    const sessionSchema = new Schema({
        customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
        // sha256 of the bearer token: a leaked collection does not leak usable tokens.
        tokenHash: { type: String, required: true, unique: true },
        expiresAt: { type: Date, required: true },
    }, { timestamps: { createdAt: true, updatedAt: false } });

    // Mongo removes expired sessions itself; requireSession also checks expiresAt, because the
    // TTL monitor only runs about once a minute.
    sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

    return mongoose.model<ISession>('Session', sessionSchema);
}
