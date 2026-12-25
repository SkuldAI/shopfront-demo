import type mongoose from 'mongoose';
import type { IProduct } from '@type/product';

export function buildProductModel(mongoose: typeof import('mongoose')): mongoose.Model<IProduct> {
    const { Schema } = mongoose;

    if (mongoose.models.Product) {
        return mongoose.models.Product as mongoose.Model<IProduct>;
    }

    const productSchema = new Schema({
        sku: { type: String, required: true, unique: true, trim: true },
        name: { type: String, required: true, trim: true, maxlength: 200 },
        description: { type: String, default: '', maxlength: 5000 },
        category: { type: String, required: true, lowercase: true, trim: true, index: true },
        priceCents: { type: Number, required: true, min: 0, validate: Number.isInteger },
        currency: { type: String, default: 'USD' },
        stock: { type: Number, required: true, min: 0, validate: Number.isInteger },
        active: { type: Boolean, default: true, index: true },
    }, { timestamps: true });

    // Backs the catalogue listing: active products of a category, by name.
    productSchema.index({ active: 1, category: 1, name: 1 });

    return mongoose.model<IProduct>('Product', productSchema);
}
