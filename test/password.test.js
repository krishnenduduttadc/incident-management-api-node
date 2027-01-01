
import test from 'node:test';
import assert from 'node:assert/strict';

import {
    hashPassword,
    verifyPassword
} from '../src/utils/password.js';

test('password hashing and verification', async () => {
    const password = 'MySecurePassword123!';

    const hash = await hashPassword(password);

    assert.notEqual(hash, password);

    assert.equal(
        await verifyPassword(hash, password),
        true
    );

    assert.equal(
        await verifyPassword(hash, 'WrongPassword123!'),
        false
    );
});
