/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║  CART/ADD_ITEM.TS                                            — FLOW MAP  ║
 * ╠══════════════════════════════════════════════════════════════════════════╣
 * ║                                                                          ║
 * ║  POST /api/cart/items          (Authorization: Bearer <session token>)   ║
 * ║                                body: { productId, quantity? }            ║
 * ║                                                                          ║
 * ║  ACTIONS:                                                                ║
 * ║    • requireSession         bearer session token → data.customer         ║
 * ║    • handleJson             parse the request body onto data.body        ║
 * ║    • validateAddItem        body → data.input, data.productId            ║
 * ║    • loadProduct            the product being added (404 when not sold)  ║
 * ║    • loadCart               the cart as it is now → data.cart            ║
 * ║    • checkMaxQuantity       400 when the cart would pass 50 units        ║
 * ║    • addToCart              add to the line, within stock and the limit  ║
 * ║    • loadCart               the updated cart → data.cart                 ║
 * ║    • formatCart             shaped by the `output` schema                ║
 * ║                                                                          ║
 * ║  Adding a product that is already in the cart raises its quantity. The   ║
 * ║  line keeps the name and price seen now; checkout re-prices every line.  ║
 * ║  Two limits: 20 units on one line, 50 units in the whole cart.           ║
 * ║                                                                          ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */
import { z } from 'zod';
import { handleJson } from '@skuldai/http-trigger/dist';
import { requireSession } from '@actions/auth/requireSession';
import { loadCart } from '@actions/cart/loadCart';
import { loadProduct } from '@actions/products/loadProduct';
import { HttpError } from '@lib/httpError';
import { OBJECT_ID_PATTERN } from '@lib/objectId';
import { parseInput, shapeOutput } from '@lib/validate';
import type { Unsafe } from '@infra/unsafe';
import type { CartResponse } from '@type/cart';
import type { CustomerResponse } from '@type/customer';
import type { ProductResponse } from '@type/product';

/** Most units of one product a cart line may hold. */
const MAX_LINE_QUANTITY = 20;

/** Most units a whole cart may hold, all lines together. */
const MAX_CART_QUANTITY = 50;

export const triggers = [{ type: 'http', method: 'POST', path: 'cart/items' }];

export const input = z.object({
    productId: z.string().regex(OBJECT_ID_PATTERN, 'must be a valid product id'),
    quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY).default(1),
});

// The cart shape is repeated in cart/get_cart and cart/remove_item on purpose: flows never import each other.
export const output = z.object({
    items: z.array(z.object({
        productId: z.string(),
        name: z.string(),
        unitPriceCents: z.number().int(),
        quantity: z.number().int(),
        lineTotalCents: z.number().int(),
    })),
    itemCount: z.number().int(),
    subtotalCents: z.number().int(),
    currency: z.string(),
});

export default [
    requireSession,
    handleJson,
    validateAddItem,
    loadProduct,
    loadCart,
    checkMaxQuantity,
    addToCart,
    loadCart,
    formatCart,
];

type AddItemInput = z.infer<typeof input>;

function validateAddItem(data: { body?: unknown }) {
    const item = parseInput(input, data.body);
    return { ...data, input: item, productId: item.productId };
}

/** Reads the units in `data.cart` (the loadCart before it) and writes nothing: a refused add leaves the cart as it was. */
function checkMaxQuantity(data: { input: AddItemInput; cart: CartResponse }) {
    const inCart = data.cart.items.reduce((units, item) => units + item.quantity, 0);

    if (inCart + data.input.quantity > MAX_CART_QUANTITY) {
        throw new HttpError(400, `a cart holds at most ${MAX_CART_QUANTITY} items`);
    }

    return data;
}

/** Reads the line's quantity from `data.cart` (the loadCart before it); the loadCart after it reloads the cart. */
async function addToCart(
    data: { customer: CustomerResponse; product: ProductResponse; input: AddItemInput; cart: CartResponse },
    unsafe: Pick<Unsafe, 'models'>,
) {
    const inCart = data.cart.items.find((item) => item.productId === data.product._id)?.quantity ?? 0;
    const quantity = inCart + data.input.quantity;

    if (quantity > MAX_LINE_QUANTITY) {
        throw new HttpError(400, `at most ${MAX_LINE_QUANTITY} of one product per cart`);
    }
    if (quantity > data.product.stock) {
        throw new HttpError(409, `only ${data.product.stock} left in stock`);
    }

    const line = { name: data.product.name, unitPriceCents: data.product.priceCents };
    if (inCart > 0) {
        await unsafe.models.Cart.updateOne(
            { customerId: data.customer._id, 'items.productId': data.product._id },
            { $set: { 'items.$.quantity': quantity, 'items.$.name': line.name, 'items.$.unitPriceCents': line.unitPriceCents } },
        );
    } else {
        await unsafe.models.Cart.updateOne(
            { customerId: data.customer._id },
            { $push: { items: { productId: data.product._id, ...line, quantity } } },
            { upsert: true },
        );
    }

    return data;
}

function formatCart(data: { cart: CartResponse }) {
    return {
        response: { result: shapeOutput(output, data.cart), success: true },
    };
}
