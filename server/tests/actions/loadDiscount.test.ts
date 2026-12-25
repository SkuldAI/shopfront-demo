/** actions/discounts/loadDiscount: code → data.discountRule, checked against the clock port. */
import { loadDiscount } from '@actions/discounts/loadDiscount';
import { fakeClock } from '../support/fakes';
import { fakeShop } from '../support/shopFakes';

function build() {
    const shop = fakeShop();
    const clock = fakeClock();
    return { shop, clock, unsafe: { models: shop.models, clock } };
}

describe('loadDiscount', () => {
    it('reads nothing without a code', async () => {
        const { shop, unsafe } = build();
        await expect(loadDiscount({ discountCode: null }, unsafe)).resolves.toEqual({ discountCode: null, discountRule: null });
        await expect(loadDiscount({}, unsafe)).resolves.toMatchObject({ discountRule: null });
        expect(shop.discounts.model.findOne).not.toHaveBeenCalled();
    });

    it('puts the usable code on data.discountRule', async () => {
        const { shop, unsafe } = build();
        const doc = shop.addDiscount({ code: 'SAVE5', type: 'fixed', value: 500, expiresAt: new Date('2024-06-01T00:00:00Z') });

        const out = await loadDiscount({ discountCode: 'SAVE5' }, unsafe);

        expect(shop.discounts.model.findOne).toHaveBeenCalledWith({ code: 'SAVE5' });
        expect(out.discountRule).toMatchObject({ _id: doc._id, code: 'SAVE5', type: 'fixed', value: 500, expiresAt: '2024-06-01T00:00:00.000Z' });
    });

    it('answers 400 discount_invalid for an unknown code', async () => {
        await expect(loadDiscount({ discountCode: 'NOPE' }, build().unsafe))
            .rejects.toMatchObject({ status: 400, response: { code: 'discount_invalid' } });
    });

    it('takes the time from the clock port', async () => {
        const { shop, clock, unsafe } = build();
        shop.addDiscount({ expiresAt: new Date('2024-01-02T03:04:05.000Z') });
        await expect(loadDiscount({ discountCode: 'WELCOME10' }, unsafe)).rejects.toMatchObject({ response: { code: 'discount_expired' } });
        expect(clock.now).toHaveBeenCalled();
    });
});
