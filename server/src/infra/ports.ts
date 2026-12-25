/**
 * Builds the ports object. Pure construction: NO I/O happens here (the database is read lazily
 * through `db.readyState()`), so it is unit-testable without a database.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { logger } from './logger';
import { clock } from './clock';
import * as config from './config';
import { verifyFirebaseToken, isFirebaseConfigured } from './firebase';
import { buildModels } from './models';
import { buildIdempotencyModel, createMongoIdempotencyStore } from './idempotency';
import { hashPassword, verifyPassword } from './passwords';
import { hmacSha256, safeEqual, sha256 } from './hashing';
import { createSandboxIntent } from './payments';
import type { Ports } from './unsafe';

export function buildPorts(): Readonly<Ports> {
    return {
        log: {
            debug: (message, meta) => { logger.debug(message, meta); },
            info: (message, meta) => { logger.info(message, meta); },
            warn: (message, meta) => { logger.warn(message, meta); },
            error: (message, meta) => { logger.error(message, meta); },
        },
        clock: { ...clock },
        ids: { uuid: () => randomUUID(), token: () => randomBytes(32).toString('base64url') },
        config: {
            firebaseConfigured: isFirebaseConfigured,
            corsOrigins: config.corsOrigins,
            port: config.port,
            paymentsWebhookSecret: config.paymentsWebhookSecret,
        },
        firebase: { verifyIdToken: verifyFirebaseToken },
        db: { readyState: () => mongoose.connection.readyState },
        passwords: { hash: hashPassword, verify: verifyPassword },
        hashing: { sha256, hmacSha256, safeEqual },
        payments: { createIntent: createSandboxIntent },
        models: buildModels(mongoose),
        // The store `withIdempotency` reads from `unsafe.idempotency` (Mongo, TTL index).
        idempotency: createMongoIdempotencyStore(buildIdempotencyModel(mongoose) as any, clock.now),
    };
}
