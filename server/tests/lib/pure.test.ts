import { toAccountResponse } from '@lib/accountResponse';
import { ACCOUNT_ROLES } from '@lib/roles';
import { fakeAccountDoc, NOW } from '../support/fakes';

describe('toAccountResponse', () => {
    it('keeps only the public fields and stringifies the id', () => {
        const doc = { ...fakeAccountDoc(), firebaseUid: 'secret', lastSeenIp: '1.1.1.1' } as any;
        const out = toAccountResponse(doc);
        expect(out).toEqual({
            _id: 'a'.repeat(24), email: 'ada@example.com', name: 'Ada', photoURL: null,
            role: 'user', settings: { locale: 'en' }, createdAt: NOW,
        });
        expect(out).not.toHaveProperty('firebaseUid');
        expect(out).not.toHaveProperty('lastSeenIp');
    });
});

describe('ACCOUNT_ROLES', () => {
    it('lists the user and admin roles', () => {
        expect([...ACCOUNT_ROLES]).toEqual(['user', 'admin']);
    });
});
