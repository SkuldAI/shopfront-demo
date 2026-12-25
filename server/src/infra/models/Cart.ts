import type mongoose from 'mongoose';
import type { ICart } from '@type/cart';

export function buildCartModel(mongoose: typeof import('mongoose')): mongoose.Model<ICart> {
    const { Schema } = mongoose;

    if (mongoose.models.Cart) {
        return mongoose.models.Cart as mongoose.Model<ICart>;
    }

    const cartItemSchema = new Schema({
        productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
        name: { type: String, required: true },
        unitPriceCents: { type: Number, required: true, min: 0 },
        quantity: { type: Number, required: true, min: 1 },
    }, { _id: false });

    // One cart per customer, created on the first add.
    const cartSchema = new Schema({
        customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, unique: true },
        items: { type: [cartItemSchema], default: [] },
    }, { timestamps: true });

    return mongoose.model<ICart>('Cart', cartSchema);
}
