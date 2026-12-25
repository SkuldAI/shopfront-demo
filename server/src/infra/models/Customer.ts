import type mongoose from 'mongoose';
import type { ICustomer } from '@type/customer';

export function buildCustomerModel(mongoose: typeof import('mongoose')): mongoose.Model<ICustomer> {
    const { Schema } = mongoose;

    if (mongoose.models.Customer) {
        return mongoose.models.Customer as mongoose.Model<ICustomer>;
    }

    const customerSchema = new Schema({
        // Unique: signup relies on the index (E11000) to refuse a second account for one email.
        email: { type: String, required: true, unique: true, lowercase: true, trim: true },
        name: { type: String, default: null, trim: true, maxlength: 100 },
        passwordHash: { type: String, required: true },
    }, { timestamps: true });

    return mongoose.model<ICustomer>('Customer', customerSchema);
}
