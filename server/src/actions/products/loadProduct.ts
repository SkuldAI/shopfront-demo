/**
 * Loads the catalogue product named by `data.productId` onto `data.product`.
 * An unknown id and a product that is no longer sold (active: false) both answer 404.
 */
import { HttpError } from '@lib/httpError';
import { toProductResponse } from '@lib/shopResponse';
import type { Unsafe } from '@infra/unsafe';

export async function loadProduct(data: { productId?: string }, unsafe: Pick<Unsafe, 'models'>) {
    const id = data.productId;

    if (!id || !unsafe.models.Product.base.isValidObjectId(id)) {
        throw new HttpError(400, 'a valid product id is required');
    }

    const product = await unsafe.models.Product.findOne({ _id: id, active: true });

    if (!product) {
        throw new HttpError(404, 'product not found');
    }

    return { ...data, product: toProductResponse(product) };
}
