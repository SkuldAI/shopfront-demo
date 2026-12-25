import defaultMongoose from 'mongoose';
import type { Models } from '@type/common';
import { buildAccountModel } from './Account';
import { buildCartModel } from './Cart';
import { buildCustomerModel } from './Customer';
import { buildDiscountModel } from './Discount';
import { buildOrderModel } from './Order';
import { buildPaymentEventModel } from './PaymentEvent';
import { buildProductModel } from './Product';
import { buildSessionModel } from './Session';

/** Compiles every model (reusing already-compiled ones). No connection is needed. */
export function buildModels(mongoose: typeof defaultMongoose = defaultMongoose): Models {
    return {
        Account: buildAccountModel(mongoose),
        Customer: buildCustomerModel(mongoose),
        Session: buildSessionModel(mongoose),
        Product: buildProductModel(mongoose),
        Cart: buildCartModel(mongoose),
        Order: buildOrderModel(mongoose),
        PaymentEvent: buildPaymentEventModel(mongoose),
        Discount: buildDiscountModel(mongoose),
    };
}
